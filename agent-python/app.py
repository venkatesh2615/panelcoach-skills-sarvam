import hashlib
import hmac
import json
import os
import sys
import subprocess
import urllib.request
import threading
import time
import spaces
import gradio as gr
import torch

from fastapi import Request, Response
from starlette.middleware import Middleware
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse
from video_ingest import ingest_youtube


process = None


def supervise():
    global process
    env = {key: value for key, value in os.environ.items() if key not in ('HF_TOKEN', 'JWT_SECRET')}
    while True:
        process = subprocess.Popen([sys.executable, 'agent.py', 'start'], env=env)
        process.wait()
        time.sleep(10)


def status():
    try:
        with urllib.request.urlopen('http://127.0.0.1:8081/', timeout=2) as check:
            if process and process.poll() is None and check.status == 200:
                return 'Sarvam PanelCoach LiveKit Agent: ONLINE'
    except OSError:
        pass
    return 'Sarvam PanelCoach LiveKit Agent: CONNECTING'


def health():
    message = status()
    return Response(message, status_code=200 if message.endswith('ONLINE') else 503)


class Readiness:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] == 'http' and scope['path'] == '/health':
            response = await run_in_threadpool(health)
            return await response(scope, receive, send)
        if scope['type'] == 'http' and scope['path'] == '/ingest-video' and scope['method'] == 'POST':
            request = Request(scope, receive)
            expected = os.environ.get('AGENT_KEY', '')
            auth = request.headers.get('authorization', '')
            supplied = auth[7:] if auth.startswith('Bearer ') else ''
            if not expected or not hmac.compare_digest(supplied, expected):
                return await JSONResponse({'ok': False, 'reason': 'Unauthorized'}, status_code=403)(scope, receive, send)
            try:
                body = await request.json()
            except Exception:
                return await JSONResponse({'ok': False, 'reason': 'Invalid JSON'}, status_code=400)(scope, receive, send)
            result = await ingest_youtube(str(body.get('url') or body.get('videoId') or ''))
            code = 200 if result.get('ok') else 422
            return await JSONResponse(result, status_code=code)(scope, receive, send)
        await self.app(scope, receive, send)


@spaces.GPU(duration=10)
def diagnose(audio):
    if audio is None:
        return 'Provide a short speech sample.'
    rate, samples = audio
    signal = torch.as_tensor(samples[:rate*12].copy(), device='cuda', dtype=torch.float32) / 32768
    if signal.ndim > 1:
        signal = signal.mean(dim=1)
    if signal.numel() < 1024:
        return 'Please record at least one second.'
    power = torch.stft(signal, 1024, 256, window=torch.hann_window(1024, device='cuda'), return_complex=True).abs().square()
    hz = torch.fft.rfftfreq(1024, 1/rate, device='cuda')
    speech = power[(hz >= 100) & (hz <= 4000)].sum() / power.sum().clamp_min(1e-10)
    level = 10 * signal.square().mean().clamp_min(1e-10).log10()
    clipped = (signal.abs() > .99).float().mean()
    advice = 'Reduce gain' if clipped > .001 else 'Move closer to the mic' if level < -40 else 'Level looks good'
    return f'{advice}. RMS {level.item():.1f} dBFS | Speech-band energy {speech.item():.0%} | Clipped {clipped.item():.2%}'


def _verify_video_token(supplied: str, expected: str, yt_url: str) -> bool:
    if not expected or not supplied:
        return False
    # Accept short-lived HMAC token "ts:hex" (2-minute TTL) so raw AGENT_KEY
    # never needs to sit inside Gradio queue/session payloads.
    if ":" in supplied:
        ts_str, sig_hex = supplied.split(":", 1)
        try:
            ts = int(ts_str)
        except ValueError:
            return False
        if abs(time.time() - ts) > 120:
            return False
        mac = hmac.new(expected.encode(), f"{ts_str}:{yt_url}".encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig_hex, mac)
    return False


async def ingest_video_api(url: str, auth_key: str) -> str:
    expected = os.environ.get('AGENT_KEY', '')
    clean_url = str(url or '')
    if not _verify_video_token(auth_key or '', expected, clean_url):
        return json.dumps({'ok': False, 'code': 'UNAUTHORIZED', 'reason': 'Unauthorized'})
    try:
        result = await ingest_youtube(clean_url)
        return json.dumps(result)
    except Exception:
        return json.dumps({'ok': False, 'code': 'VIDEO_NEEDS_TRANSCRIPT', 'reason': 'Video extraction failed. Paste the transcript or upload an .srt/.vtt file.'})


if __name__ == '__main__':
    threading.Thread(target=supervise, daemon=True).start()
    dashboard = gr.Interface(
        fn=status, inputs=[], outputs=gr.Textbox(label='Agent status'), live=True, title='Sarvam PanelCoach')
    diagnostic = gr.Interface(fn=diagnose, inputs=gr.Audio(type='numpy'),
                              outputs='text', title='Optional microphone diagnostic',
                              description='Submit up to 12 seconds of test speech for GPU analysis. Never upload an interview or sensitive information.')
    with gr.Blocks(title='Sarvam PanelCoach') as ui:
        gr.TabbedInterface([dashboard, diagnostic], ['Agent status', 'Audio check'])
        gr.api(ingest_video_api, api_name='ingest_video')
    # The ZeroGPU proxy owns port 7860. Gradio selects the internal listener.
    ui.launch(app_kwargs={'middleware': [Middleware(Readiness)]})

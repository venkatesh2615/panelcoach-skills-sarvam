import { api } from "./shared";
import { Room, RoomEvent, Track } from "livekit-client";
export function record(
  room: Room,
  cam: MediaStream,
  monitor: MediaStream,
  token: string,
  onError: () => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const audio = new AudioContext(),
    mix = audio.createMediaStreamDestination();
  const add = (s: MediaStream) => audio.createMediaStreamSource(s).connect(mix);
  add(cam);
  const sub = (t) => {
    if (t.kind === Track.Kind.Audio) add(new MediaStream([t.mediaStreamTrack]));
  };
  room.on(RoomEvent.TrackSubscribed, sub);
  const [screen, pip] = [monitor || cam, cam].map((s) => {
    const v = document.createElement("video");
    v.srcObject = s;
    v.muted = true;
    void v.play();
    return v;
  });
  const timer = setInterval(() => {
    ctx.drawImage(monitor?.active ? screen : pip, 0, 0, 1280, 720);
    if (monitor?.active) ctx.drawImage(pip, 1010, 550, 254, 154);
  }, 100);
  const stream = canvas.captureStream(10);
  stream.addTrack(mix.stream.getAudioTracks()[0]);
  const recorder = new MediaRecorder(stream, {
    mimeType: "video/webm",
    videoBitsPerSecond: 1300000,
  });
  let seq = 0,
    pending = Promise.resolve();
  recorder.ondataavailable = ({ data }) => {
    if (!data.size) return;
    const index = seq++;
    pending = pending.then(async () => {
      for (let retry = 0; retry < 3; retry++)
        try {
          const { url } = await api(
            "candidate/proctoring-chunk",
            { seq: index },
            token,
          );
          if ((await fetch(url, { method: "PUT", body: data })).ok) return;
        } catch {}
      onError();
    });
  };
  recorder.start(30000);
  return () =>
    new Promise<void>((resolve) => {
      recorder.onstop = () => {
        clearInterval(timer);
        room.off(RoomEvent.TrackSubscribed, sub);
        audio.close();
        pending.finally(resolve);
      };
      recorder.stop();
    });
}

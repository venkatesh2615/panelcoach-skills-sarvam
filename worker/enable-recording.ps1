# Run from worker/ after enabling R2 in the Cloudflare dashboard.
$ErrorActionPreference = 'Stop'
if (Select-String -Path wrangler.toml -SimpleMatch '[[r2_buckets]]' -Quiet) {
    throw 'R2 binding already configured. Check the lifecycle rule before redeploying.'
}
wrangler r2 bucket create sarvam-interview-media
if ($LASTEXITCODE) { throw 'R2 creation failed. No binding deployed.' }
wrangler r2 bucket lifecycle add sarvam-interview-media --name "delete-proctoring-after-5-days" --prefix "recordings/" --expire-days 5
if ($LASTEXITCODE) { throw 'Lifecycle setup failed. Recording remains disabled.' }
Get-Content r2.toml | Add-Content wrangler.toml -Encoding ascii
wrangler deploy
if ($LASTEXITCODE) { throw 'Worker deployment failed.' }

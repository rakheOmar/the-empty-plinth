# Optional Windows NVIDIA local inference

This is a user-operated local inference option, not a replacement for the cloud development environment. The Windows build has not been tested on the physical laptop; no driver installation or downloaded Windows binary was executed during this development run.

## Verified upstream artifacts

Check that the existing NVIDIA driver supports CUDA 12.4 with `nvidia-smi`. The RTX 4060 is a suitable CUDA-class GPU, but available VRAM and actual performance depend on the machine and driver. No speed estimate is claimed.

Download the following exact files from the official [llama.cpp b13368 release](https://github.com/ggml-org/llama.cpp/releases/tag/b13368). Both CUDA artifact hashes match the [upstream release provenance attestation](https://github.com/ggml-org/llama.cpp/attestations/82175942).

| Official file | SHA-256 |
|---|---|
| `llama-b13368-bin-win-cuda-12.4-x64.zip` | `3295675782a69300436556f588fc56c3bd09200c6c9a259aca1114c0bcd56654` |
| `cudart-llama-bin-win-cuda-12.4-x64.zip` | `8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6` |

Use the [pinned Minico M2.1 1.7B Q4_K_M GGUF](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-GGUF/resolve/6be0a2d192e956ad2137a7c339e837c1c6c14c57/Minico-M2.1-1.7B-Q4_K_M.gguf?download=true) (1,099,628,736 bytes), matching the previously verified project model manifest. The pinned model digest is identical to the Linux-verified file; this guide does not claim a new Windows download verification.

Verify all downloaded files before extracting or executing them. In PowerShell from the download directory:

```powershell
$expected = @{
  "llama-b13368-bin-win-cuda-12.4-x64.zip" = "3295675782a69300436556f588fc56c3bd09200c6c9a259aca1114c0bcd56654"
  "cudart-llama-bin-win-cuda-12.4-x64.zip" = "8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6"
  "Minico-M2.1-1.7B-Q4_K_M.gguf" = "0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db"
}
foreach ($file in $expected.Keys) {
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256 -ErrorAction Stop).Hash -ne $expected[$file]) {
    throw "Checksum mismatch: $file"
  }
}
```

Extract both verified ZIPs into a new directory, keeping the CUDA DLLs alongside `llama-server.exe`. Keep the model outside the repository. From the extracted server directory, adjust the model path and run:

```powershell
.\llama-server.exe --version
.\llama-server.exe --list-devices
.\llama-server.exe -m "C:\path\to\Minico-M2.1-1.7B-Q4_K_M.gguf" --host 127.0.0.1 --port 8080 -ngl auto -t 4 -tb 4 -c 8192 -np 1 --cache-ram 512 --jinja --no-reasoning-preserve --no-webui --no-agent
```

Check startup logs for NVIDIA device detection and actual layer offload rather than assuming GPU use. These options are supported by the [pinned server version](https://github.com/ggml-org/llama.cpp/blob/b13368/tools/server/README.md). In a second PowerShell window, wait for a real healthy response:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/health
```

Expect `status: ok`. From the project root:

```powershell
bun install --frozen-lockfile
bun run dev
```

Open `http://127.0.0.1:5173`. The Vite proxy already targets the correct loopback Minico endpoint; no app configuration change is needed.

If CUDA loading fails, the official Windows x64 CPU archive from the same release is an alternative: `llama-b13368-bin-win-cpu-x64.zip`, SHA-256 `6ddc1b22f4d41c191097cb1474e6ccc64d76f006c2b178cb04c61e64cddc103f`. Verify it before extraction, extract into a separate clean directory, and run the same server command with `-ngl 0`.

Keep the unauthenticated server bound to loopback only. Do not expose it publicly. Press Ctrl+C to stop it when finished. Preserve the existing model license and notices in `tools/minico`. Offline documentary gameplay remains available.

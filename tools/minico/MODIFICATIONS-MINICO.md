# Modifications

This GGUF repo is a derivative of LFM3-1.7B, via Minico M2 and Minico M2.1, distributed under the LFM Open License v1.0 in
`LICENSE` (the same license as LFM3-1.7B).

How the files were made, from Minico M2.1's weights:

- `Minico-M2.1-1.7B-F16.gguf`: converted from the Minico M2.1 Hugging Face files with llama.cpp b11976
  (`convert_hf_to_gguf.py --outtype f16`).
- `Minico-M2.1-1.7B-Q8_0.gguf`, `Minico-M2.1-1.7B-Q6_K.gguf` and `Minico-M2.1-1.7B-Q4_K_M.gguf`: quantised from the F16 file
  with llama.cpp b11976 `llama-quantize`.
- Each GGUF file embeds Minico M2.1's chat template. The display name in each file was set to `Minico M2.1 1.7B`.
- `LICENSE` is an unmodified copy of LFM Open License v1.0.
- `README.md`, `MODIFICATIONS.md` and `SHA256SUMS`: added by Minico.

If you share this model, include `LICENSE` and the notices in this file.

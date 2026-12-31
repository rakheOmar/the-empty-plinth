# Modifications

This ONNX build of Minico M2.1 is a Derivative Work of LFM3-1.7B, via Minico M2 and Minico M2.1, distributed under the LFM Open
License v1.0 in `LICENSE` (the same license as LFM3-1.7B).

Changes from [LiquidAI/LFM3-1.7B-ONNX](https://huggingface.co/LiquidAI/LFM3-1.7B-ONNX) at revision
`57c125dfa29f2d39157e280b1d1f7480b8736d8d`, whose q4f16 graph layout was used:

- `onnx/model_q4f16.onnx_data`: CHANGED. Minico M2.1's weights (`model.safetensors` SHA-256
  `38ecd6923dd60dbacfd6e44045d311e86b09dd770ee3943376baa043cbd0693e`) were placed into Liquid AI's q4f16 layout.
  153 of 286 tensors differ from stock LFM3-1.7B and were requantized with ONNX Runtime's quantizer.
- `onnx/model_q4f16.onnx`: CHANGED in its inline tensor values only. The graph nodes are identical to Liquid AI's.
- `chat_template.jinja`: CHANGED. Minico M2.1's chat template, in place of Liquid AI's.
- `tokenizer.json`, `tokenizer_config.json`: CHANGED. Minico M2.1's tokenizer files (the same vocabulary and special tokens as
  LFM3-1.7B).
- `README.md`, `MODIFICATIONS.md`: ADDED by Minico.

`LICENSE` is an unmodified copy of LFM Open License v1.0.

If you share this model, include `LICENSE` and the notices in this file.

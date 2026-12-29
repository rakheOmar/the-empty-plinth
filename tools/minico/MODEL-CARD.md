---
license: other
license_name: lfm1.0
license_link: LICENSE
base_model: Mincofficial/Minico-M2.1-1.7B
base_model_relation: quantized
pipeline_tag: text-generation
tags: [reasoning, small-model, gguf, llama.cpp]
---

# Minico M2.1 (1.7B) — GGUF

Minico M2.1 is a 1.7B reasoning model by Mincofficial, built from [Minico M2](https://huggingface.co/Mincofficial/Minico-M2-1.7B) (fine-tuned from Liquid AI's LFM3-1.7B). It thinks before it answers, counts how long it has been thinking, and wraps up in time. You choose how long it may think: `low`, `medium` (default) or `high`. This repo contains GGUF files for llama.cpp. Main repo: [Mincofficial/Minico-M2.1-1.7B](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B).

## Files

Each file embeds M2.1's chat template. Built with llama.cpp b11976. Sizes are decimal GB.

| File | Size | SHA-256 | Notes |
|---|---|---|---|
| `Minico-M2.1-1.7B-Q6_K.gguf` | 1.43 GB (1,427,639,232 bytes) | 77e6ac99f54f7c0fe001a372d51f95f63dd8cac3b1e96b844e705686a7b2c835 | Recommended. |
| `Minico-M2.1-1.7B-Q4_K_M.gguf` | 1.10 GB (1,099,628,736 bytes) | 0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db | Smaller. |
| `Minico-M2.1-1.7B-Q8_0.gguf` | 1.85 GB (1,846,239,424 bytes) | 0b1414e5cc8a73b5aea9b5254f2253ef9b13693befe7ce986dfc1aee2b44164f | Near-full. |
| `Minico-M2.1-1.7B-F16.gguf` | 3.47 GB (3,466,627,264 bytes) | 599001e1ab84351bfaadc0313efba3aebb2de0bcd335634ba5fd139a7b04ccaf | Full. |

## Running with llama.cpp

```bash
llama-server -m Minico-M2.1-1.7B-Q6_K.gguf --jinja -c 32768 --no-reasoning-preserve
```

- **Setting:** `low`, `medium` or `high`; none = `medium`. M2.1's setting names differ from M2's: M2's `low`, `high`, `max` are M2.1's `low`, `medium`, `high`. So `high` now means what M2 called `max`; `max` is still accepted and means `high`.
  Set it with the request field `"chat_template_kwargs": {"reasoning_effort": "low"}`
  or the server flag `--chat-template-kwargs '{"reasoning_effort":"low"}'`.
- **Thinking output:** `--reasoning-format auto` (default) or `deepseek` puts thinking in `reasoning_content`.
- **Earlier turns' reasoning:** the model was trained and tested without it in the chat history. `--no-reasoning-preserve` keeps
  it out.
- **Context:** `-c 32768` leaves room for long answers and keeps memory use low. For `high`, which can think to about 28,000
  tokens on code and hard math, use `-c 40960`.
- **Sampling:** temperature 0.6, top_p 0.95, min_p 0.05. The files carry these as defaults and llama.cpp applies them; set
  them yourself in a runtime that doesn't.

## Results

**Frontier 1.7B performance with fewer tokens.** At its default setting (`medium`), M2.1 scores about the same as LFM3-1.7B (72.2 vs 73.4) with **42% fewer tokens**. With answers limited to 16k tokens it scores 7 points higher (70.7 vs 63.8) with 24% fewer. The trade-off: when answers can run to 32k tokens, M2 (75.5) and MiniCPM5-2B (75.8) score clearly higher than M2.1's default (72.2). They use more tokens (6,931 and 8,705 against 5,070). M2.1 on `high` reaches 75.2.

The test used the full-precision model; the files in this repo weren't part of it. Full results: [Mincofficial/Minico-M2.1-1.7B](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B).

## License

LFM Open License v1.0 (see `LICENSE`), the same as LFM3-1.7B. Companies with $10 million or more in annual revenue can't use it commercially. If you share this model, include `LICENSE` and the notices in `MODIFICATIONS.md`. Built on LFM3-1.7B by Liquid AI. This repo is a derivative of LFM3-1.7B, via Minico M2 and M2.1.

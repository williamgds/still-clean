# STILL//CLEAN

> **still** (n.): the apparatus used to distil. Is your prompt still clean, or does it smell of distillery?

Paste or drop an AI agent's prompt (`.md`, `.txt`, `.json`, `.yaml`) and Still Clean flags the lines that AI providers' anti-distillation rules go after, then tells you how affected the prompt is, in percent.

**Live:** https://still-clean-pi.vercel.app

![Support Open Source Models](https://img.shields.io/badge/support-open%20source%20models-f5ff3b?style=flat-square&labelColor=07060d)

## Everything runs in your browser

There is no backend. The page is static HTML, CSS and one script. Its Content-Security-Policy sets `connect-src 'none'`, so the browser cannot send your prompt anywhere, even by mistake. There are no analytics and nothing is stored. The only external request is for Google Fonts, and it carries no prompt text.

## What it flags

| Level | Rule | What it catches |
|---|---|---|
| High | Reasoning tags or scratchpad | `<thinking>`, `<reasoning>`, scratchpad sections in the output |
| High | Think out loud | thinking aloud, narrating or walking through the thought process |
| High | Reasoning requested in the output | write, show or return the reasoning, chain of thought or private notes |
| High | Outputs meant to train another model | training, fine-tuning or distilling a model on the outputs |
| High | Teacher–student or model cloning | teacher/student models, replicating the model's behaviour |
| Medium | Reasoning field in the output schema | a `reasoning` / `thinking` key in a JSON or YAML schema |
| Medium | Bulk generation of examples | hundreds of examples, Q&A pairs, synthetic datasets |
| Medium | Probing the model's internals | asking for its system prompt, weights or training data |
| Tip | Old-style thinking nudge | "think step by step", "think carefully", "take your time": not blocking, just unnecessary on reasoning models |

Negated instructions ("do not include your reasoning") are not flagged. Tips do not count toward the percentage.

The score is `100 × (1 − Π(1 − wᵢ))` over the flagged lines, with weights high 0.5, medium 0.22, tip 0.

## How it works

Static analysis, no AI model involved. The text is split into sentences (prose) and lines (code blocks, JSON, YAML). Each rule is a set of regular expressions over word stems in English and Spanish, with "must also contain", "must not contain" and negation checks. The rules live in [`src/rules.json`](src/rules.json).

The build XOR-encodes the rules into the engine and runs the bundle through [javascript-obfuscator](https://github.com/javascript-obfuscator/javascript-obfuscator). That only makes the deployed file awkward to lift; the readable source is right here.

## Develop

```bash
npm install
npm test        # rule cases
npm run build   # → dist/
```

Serve `dist/` with any static server. To deploy on Vercel, run `vercel deploy --prod` from the repo root (it builds with `vercel.json`), or from `dist/` to upload only the built files.

## Disclaimer

A heuristic scan of the text, not a provider's verdict: it estimates risk, it does not guarantee a request will or will not be refused. The rules will be updated as the guardrails of our beloved frontier models keep shifting. No responsibility if the models stop your prompt anyway: this is a guide, and a bit of a protest.

It exists to remove false positives from legitimate agents. A 0% score does not make distillation allowed: using a provider's outputs to build a competing model is restricted by its terms ([Anthropic](https://www.anthropic.com/legal/aup), [OpenAI](https://openai.com/policies/terms-of-use/), [Google](https://ai.google.dev/gemini-api/terms)). Not affiliated with any AI provider.

## License

[MIT](LICENSE)

## Semantic scan (beta, branch `semantic-proto`)

An opt-in second layer catches paraphrases the rules miss. It compares each prose
clause that no rule matched, and that carries no negation, with a few generic
prototype sentences per category, using
[`Xenova/paraphrase-multilingual-MiniLM-L12-v2`](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2)
(Apache-2.0, quantized, ~135 MB) through Transformers.js. A match is reported as
**possible**, weighs 15 %, and never changes the provider verdicts.

- `npm run model` downloads the model at a pinned revision and checks its SHA-256.
- `npm run build` copies Transformers.js, the ONNX Runtime wasm and the model into
  `dist/`, so the browser loads everything from this origin (CSP `connect-src 'self'`,
  `'wasm-unsafe-eval'`). Your text still never leaves the tab.
- `npm run test:sem` prints the threshold sweep on a paraphrase set and fails on any
  false positive at the configured threshold (`sem.thr` in `src/rules.json`).

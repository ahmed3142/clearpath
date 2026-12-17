# hs-bge-small-v1

The model behind `POST /v1/hs/suggest`. It runs on the CPU with onnxruntime, offline.

| File | What it is |
|---|---|
| `model.onnx` | Our fine-tuned model. Inputs `input_ids`, `attention_mask`, `token_type_ids`; output `embedding`, already pooled and unit length. Its matrix multiplications are int8, one scale per channel; the rest is full precision |
| `tokenizer.json` | The matching tokenizer |
| `vectors.npz` | One vector per tariff line (7,446) and per subheading (5,612), float16 |
| `vectors.json` | When the vectors were built, and from which model, tokenizer and wording files (SHA-256) and encoder settings. The app refuses vectors built from anything else, and stops if the vectors, the wording and the tariff list different codes |

## How it was made

1. **Base model:** [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), 33M parameters.
2. **Fine-tuning:** on 13,198 US customs rulings, using only the subheadings found in Bangladesh's tariff. The ruling text is matched to each subheading's tariff wording. The code is in `ml/` and the report in `ml/reports/hs-model-v1.md`.
3. **Training:** `ml/kaggle/train.py` on a Kaggle T4. The code was merged in pull request #11.
4. **Export:** `ml/kaggle/export.py` on Kaggle (run 3, 17 Dec 2026), which writes three versions.
5. **Choosing a version:** on the rulings' dev split only (164), each version run through this backend with `uv run python -m tools.score_hs_rulings --split dev --model <file>`:

| Version | Size | Top 1 | Top 3 | Top 10 |
|---|---|---|---|---|
| Full precision | 133 MB | 44.5% | 57.3% | 74.4% |
| **Matrix multiplications int8 (shipped)** | **70 MB** | **45.1%** | **57.9%** | **72.0%** |
| Every weight int8 | 34 MB | 39.0% | 57.3% | 69.5% |

The shipped version is as good as full precision on dev, and fits in git. Its SHA-256 is `8759f559fcaaeb7a04c2af3e76afffffe8333856cc047a39165309203ddcb134`.

Keyword search gets no weight in the ranking. On dev, every weight tried (0.02 to 1.0) moved the right code down (`app/hs/suggest.py`).

On the test split (174), scored once after both choices, the backend's top 1 is 37.9%, top 3 55.2% and top 10 69.0%. Keyword search scores 14.4%, 21.3% and 28.7%. The export run also wrote test scores for every version, encoded in batches. Those were not used for choosing, and `export.py` now scores the versions on dev only.

### What these numbers do not show

- **Only 6 digits are tested.** The figures come from US rulings, not Bangladeshi invoices. Inside a subheading, lines are ordered by how close their full wording is to the invoice. That choice between sibling lines is untested. So is the even blend of subheading and line scores that interleaves lines from different subheadings.
- **The test set resembles the training set more than real invoices will.** About 30% of the dev and test rulings share at least half their words with a training ruling: 54 of 164 and 49 of 174. Training dropped only those sharing 70% or more. New wording may score lower.
- **Long texts are cut.** The longest tariff texts are truncated at 256 tokens, as they were in training.

Texts are encoded one at a time (see `app/hs/encoder.py`).

To rebuild the vectors after changing the model or the tariff wording, run `uv run python -m tools.build_hs_index`.

## Licences

- **Training data:** [Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs](https://huggingface.co/datasets/Dayanand314Krishna/cross_rulings_hts_dataset_for_tariffs), Apache-2.0, revision `0a66ad3`.
- **Base model:** BAAI/bge-small-en-v1.5, MIT. Its licence:

```
MIT License

Copyright (c) 2022 staoxiao

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

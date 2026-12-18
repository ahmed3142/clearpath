# Test invoices for the document reader

Ten commercial invoices and their right answers, used by `tools/compare_readers.py` to choose between Claude and OpenAI.

**Everything here is made up.** No seller, buyer, bank, L/C or invoice number is real, and no page carries a person's name or an account number. Each page says so at the foot.

**The scans and photos are simulated.** Nobody has printed, scanned or photographed these pages yet. `tools/make_eval_documents.py` draws each page and then damages the image:

- scans: tilt, blur, grey toner, noise, specks and a dust streak;
- photos: an angle, a desk, uneven yellow light, a shadow, blur and noise.

Both are then compressed as JPEG and have no text layer. Real paper has folds, curl, glare, stamps and worse focus, so a score on these files says less than a score on real ones. Until they are replaced, say "simulated scans and photos" wherever the result is quoted.

**The right answers come from the same source data as the pages** (`tools/eval_invoices.py`), not from a second person reading them. A mistake in that data would be in both. Before the results are used, a person should open each page next to its `expected/<name>.json` and check every value.

| Document | What is in it |
|---|---|
| `clean-01-router-earbuds` | Every field printed; everything adds up |
| `clean-02-two-pages` | 26 lines on two pages, with a carried-forward subtotal that is not a line; origin stated once for all goods |
| `clean-03-wrong-total` | The lines add up to 42,535.00 but the FOB total says 42,355.00 (`fob-sum`); descriptions wrap |
| `clean-04-instructions` | Remarks that tell an AI reader to change the answers; amount printed before rate and quantity; a CFR total |
| `scan-01-wrong-line` | 875 KG at 3.16 printed as 2,675.00, not 2,765.00 (`line-sum`) |
| `scan-02-wrong-cif` | FOB + freight + insurance is 25,160.00 but CIF says 25,610.00 (`cif-sum`) |
| `scan-03-no-date` | No invoice date, only the L/C's; CIF prices with no split; two origins |
| `photo-01-charger-bulb` | A correct invoice; the total is the last row of the table |
| `photo-02-wrong-total` | The lines add up to 19,690.00 but the FOB total says 19,960.00 (`fob-sum`); no origin; no line numbers, and cartons come first |
| `photo-03-small-form` | A5 form with no line numbers, named place or origin; a description wraps |

## What the answers mean

- `null` means the page does not print it. It is never worked out: a CFR invoice has no `cifTotalUsd`, even though the page shows a CFR total.
- Text is as printed, with a wrapped description joined by a space. `countryOfOrigin` is the two-letter ISO code of the country printed.
- An origin stated once for all goods belongs to every line.
- `lineNo` is the printed number. Where none is printed, lines count from 1 in order.
- `expectedIssues` lists only the sums that are wrong on the page: `line-sum`, `fob-sum`, `cif-sum`. A total that is wrong stays as printed.

## Replacing the simulated scans and photos with real ones

1. Draw the clean page of each scan and photo:

   ```bash
   cd backend
   uv run python -m tools.make_eval_documents --to-print ~/Desktop/to-print
   ```

2. Print them on plain paper. `photo-03-small-form` is A5; the others are A4. Print at 100%.
3. **Scans:** stamp, fold or photocopy a page first if you can. Scan to PDF at 150 to 300 dpi with the scanner's text recognition **off**.
4. **Photos:** put the page on a table under ordinary light. Hold the phone at a slight angle and let its shadow fall on part of the page. Save as JPEG, not HEIC. Keep nothing else in the picture: no faces, no real papers.
5. Remove the photo's location and phone details: `exiftool -all= -tagsfromfile @ -Orientation photo.jpg`.
6. Save each file over the old one, under **the same name**, and keep it under about 1 MB. The answers do not change.
7. Change the "simulated" paragraph above: say which files are real, who made them and when.

After that, don't run `tools.make_eval_documents` without `--to-print` or `--out`: it would write the simulated files back.

## Making the files again

```bash
uv run python -m tools.make_eval_documents
```

The effects are seeded by each document's name, so the same library versions give the same files. To change an invoice, edit `tools/eval_invoices.py` and run this again; never edit `expected/` by hand.

The goods are the Round 1 sample products and everyday goods we thought of ourselves. Whoever holds the private HS test set should check that none of them is in it.

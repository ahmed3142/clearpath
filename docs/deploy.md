# Putting ClearPath online

The website is static files on Vercel. The API is one container, built from `backend/Dockerfile`, that keeps the tariff and the HS model in memory. It needs a host that gives it **1 GB of memory and never puts it to sleep**.

Both have been online since 20 Dec 2026: the API at https://api-production-7cdcb901.up.railway.app and the site at https://clearpath-bd.vercel.app. These are the steps for the owner of the accounts. To update them, go to [Deploying again](#deploying-again).

## Which host

Read from each host's own pages on 17 Dec 2026. Prices are in US dollars a month.

| Host | Smallest plan with 1 GB | Sleeps when idle? | Price | For us |
|---|---|---|---|---|
| **Railway**, Hobby | Up to 48 GB per service; you pay for what it uses ([plans](https://docs.railway.com/reference/pricing/plans)) | Only if you switch on [Serverless](https://docs.railway.com/pricing/cost-control) | $5, which covers the first $5 of use. Memory is $10 per GB, CPU $20 per vCPU | **Recommended** |
| Render, `1c-2g` | 1 CPU, 2 GB. The plan below it has 512 MB ([pricing](https://render.com/pricing)) | Paid plans don't. The free one does after 15 minutes and takes about a minute to wake ([FAQ](https://render.com/docs/faq)) | $25 | Good, but dearer |
| Fly.io, `shared-cpu-1x` 1 GB | 1 shared CPU, 1 GB ([pricing](https://docs.fly.io/about/pricing)) | Yes, as `fly launch` sets it up. Set `auto_stop_machines = "off"` ([docs](https://docs.fly.io/launch/autostop-autostart)) | $8.50 in Singapore | A shared CPU is held to 6.25% once its burst runs out ([docs](https://docs.fly.io/machines/cpu-performance)), too little for the HS model. A full CPU with 2 GB is $33 |

**Use Railway's Hobby plan.** It doesn't sleep unless told to, it has a [Singapore region](https://docs.railway.com/reference/regions), and its proxy writes the visitor's address in a header the visitor cannot fake. At the 200 to 350 MB we measured, memory costs about $2 to $3.50 a month, so light use should stay near the $5. Don't use the trial or Free plan: the trial [stops after 30 days or $5](https://docs.railway.com/reference/pricing/free-trial), and Free gives 0.5 GB.

## What the container needs

Measured on 17 Dec 2026 with `docker run --cpus 1 --memory 1g -e PORT=9137`, on an Apple silicon laptop. A host's CPU will differ. The document reader is not in these numbers; it is measured in the next table.

| | |
|---|---|
| Start to first `/health` answer | about 1 second |
| Memory when idle | 200 MB |
| Highest memory, with 8 requests of 100 long lines at once | 344 MB |
| HS codes for 6 invoice lines | 0.1 seconds |
| HS codes for 100 lines of 500 characters | 3 seconds |

### With the document reader, under attack

Measured on 20 Dec 2026, the same way: `--cpus 1 --memory 1g`, the offline reader, a fresh container for each row. A normal upload (`clean-01-router-earbuds.pdf`) was sent during each attack and after it.

| Attack | Its answer | Normal upload during / after | Highest memory |
|---|---|---|---|
| None | | 200 in 0.2 s / 0.2 s | 338 MB |
| A 7060 × 7060 see-through PNG, 190 KB | 422, too many pixels, in 0.2 s | 200 in 0.2 s / 0.2 s | 255 MB |
| A 9 KB PDF that draws one self-crossing shape 200,000 times | 422, could not be opened, in 3.4 s | 200 in 2.6 s / 0.2 s | 840 MB |
| Three of that PDF at once | 422 each, the last in 10.4 s | 200 in 9.5 s / 0.2 s | 841 MB |
| A 10-page scan, 3000 × 3000 pixels a page, 9 MB | 200 in 5.1 s | 200 in 4.3 s / 0.2 s | 506 MB |
| Four photos at once | 200 each, the last in 3.2 s | 200 in 2.4 s / 0.2 s | 350 MB |

The kernel killed nothing, and the container never restarted. Documents are read one at a time, so a normal upload waits behind an attack, by up to about 10 seconds. The highest reading is the PDF process, held to 900 MB of address space (`MEMORY` in `app/extract/worker.py`), on top of the API's own 330 MB. That leaves about 180 MB to spare in 1 GB. **Give the host 2 GB:** Railway bills the memory used, not the limit, so the extra room costs nothing until it is needed.

Run **one** copy. The rate limits are counted in its memory, so each extra copy would allow as much again.

## 1. The API on Railway

Use the team's own Railway account. Check which account is signed in before you create anything.

1. Choose the Hobby plan. Set a usage alert. A hard limit [takes the API offline](https://docs.railway.com/pricing/cost-control) when it is reached, so keep it well above $5 until Demo Day is over.
2. New project → deploy from the GitHub repo `ahmed3142/clearpath`, branch `main`.
3. In the service's **Settings**:
   - Root Directory: `/backend`. Railway then finds the `Dockerfile` there.
   - Region: Southeast Asia (Singapore). One replica.
   - Deploy → Replica Limits: 1 vCPU and 2 GB (see the attack table above).
   - Deploy → Healthcheck Path: `/health`.
   - Deploy → Enable Serverless: **off**.
4. In **Variables**, add the three below. Leave `PORT` alone; Railway sets it.

   ```
   CLEARPATH_ALLOWED_ORIGINS=https://clearpath-bd.vercel.app
   CLEARPATH_CLIENT_IP_HEADER=X-Real-IP
   CLEARPATH_READER=claude
   ```

   For the AI reader, also add the key of the provider you chose: `ANTHROPIC_API_KEY` for Claude, or `OPENAI_API_KEY` with `CLEARPATH_READER=openai`. Type it into the host's page yourself and [seal it](https://docs.railway.com/variables#sealed-variables). Never put it in git, a chat or a screenshot, and set a spending limit at the provider. The API also caps paid reads at 150 a day in all and 15 per address (`CLEARPATH_AI_READS_PER_DAY`, `CLEARPATH_AI_READS_PER_ADDRESS_PER_DAY`), then reads with the offline reader. Without a key, use `CLEARPATH_READER=local`: the offline reader, which is much weaker on scans and photos.

5. Deploy, then Settings → Networking → **Generate Domain**. That address is `https://<your-host>` below.

### Settings

| Variable | Default | What it does |
|---|---|---|
| `CLEARPATH_ALLOWED_ORIGINS` | `http://localhost:3000` | Sites whose pages may call the API, with commas between them |
| `CLEARPATH_CLIENT_IP_HEADER` | none | The header that holds the visitor's address |
| `CLEARPATH_READER` | `auto` | Who reads uploaded invoices: `claude`, `openai`, `local` (on the server, no key needed) or `auto`, which takes the provider whose key is set, Claude first, else `local` |
| `ANTHROPIC_API_KEY` | none | Claude's key. Secret. No `CLEARPATH_` in front |
| `OPENAI_API_KEY` | none | OpenAI's key. Secret. No `CLEARPATH_` in front |
| `CLEARPATH_CLAUDE_MODEL`, `CLEARPATH_OPENAI_MODEL` | `claude-sonnet-5-5`, `gpt-6.2-sol` | The model each reader asks for |
| `CLEARPATH_READER_TIMEOUT` | `60` | Seconds to wait for the AI reader |
| `CLEARPATH_METRICS_TOKEN` | none | Turns on `GET /metrics`, in the Prometheus format, for anyone who sends `Authorization: Bearer <token>`. Secret. Not set: no `/metrics` |
| `CLEARPATH_REQUESTS_PER_MINUTE` | `120` | For each address, all requests except the next row and `/health` |
| `CLEARPATH_EXTRACTS_PER_MINUTE` | `10` | For each address, documents read (`POST /v1/extract`) |
| `CLEARPATH_MAX_UPLOAD_MB` | `12` | Largest `/v1/extract` request, so a 10 MB file fits with its form data |
| `CLEARPATH_MAX_BODY_KB` | `512` | Largest request anywhere else |

**About the address header.** The API sits behind the host's proxy, so every connection seems to come from the proxy. Without the setting, all visitors share one allowance. Name only a header the host **overwrites** on every request. If the host passes on what the visitor sent, anyone can get round the limits by making up addresses.

| Host | Value | Why |
|---|---|---|
| Railway | `X-Real-IP` | [Documented](https://docs.railway.com/networking/public-networking/specs-and-limits) as the client's address. Staff say the proxy [overwrites it and that it is the one to use for rate limits](https://station.railway.com/questions/need-authoritative-client-ip-proxy-tru-090eac86), but that this could change |
| Fly.io | `Fly-Client-IP` | [Documented](https://docs.fly.io/networking/request-headers) as the client's address as their proxy sees it |
| Render | `CF-Connecting-IP`, unconfirmed | Render's docs don't say. Run the check in step 3 first |
| Your own single nginx or Caddy | `X-Forwarded-For` | The API reads only the last address in the list, the one your proxy added |

**About the reader.** With an AI reader, the pages of every uploaded invoice are sent to that provider. When it fails, has no key or runs out of time, the offline reader takes over and the answer says so in its `issues`.

People on one Wi-Fi often share an address, and so an allowance. If a full room will use the site on Demo Day, raise `CLEARPATH_REQUESTS_PER_MINUTE` before it.

## 2. The website on Vercel

In the repo owner's Vercel account, in the `clearpath-bd` project:

1. Settings → Git: connect `ahmed3142/clearpath`.
2. Settings → Environments → Production → Branch Tracking: `main`.
3. Settings → Environment Variables: add `NEXT_PUBLIC_API_URL` = `https://<your-host>`, with no slash at the end, for Production. It is public, so choose **Config**, not Secret.
4. Redeploy. The address is written into the JavaScript when the site is built, so it [only applies to new deployments](https://vercel.com/docs/environment-variables).

To use the API from a preview deployment, also set the variable for Preview, and add the preview's address to `CLEARPATH_ALLOWED_ORIGINS`.

## 3. Check it

```bash
API=https://<your-host>
SITE=https://clearpath-bd.vercel.app
```

- [ ] It answers: `curl -s $API/health` says `"status":"ok"`, and `$API/docs` opens.
- [ ] The site may call it. This prints the site's address:
  ```bash
  curl -si -H "Origin: $SITE" $API/health | grep -i access-control-allow-origin
  ```
- [ ] A body that is too large gets a 413 with a message:
  ```bash
  head -c 600000 /dev/zero | curl -s -X POST --data-binary @- -H "Origin: $SITE" -w '\n%{http_code}\n' $API/v1/boe/draft
  ```
- [ ] The rate limit works and a made-up address does not get round it. Expect both `200` and `429`. All `200` means the header is not safe to trust, or requests arrived too slowly to reach the limit:
  ```bash
  seq 250 | xargs -P 40 -I{} curl -s -o /dev/null -w '%{http_code}\n' \
    -H 'X-Real-IP: 198.51.100.{}' -H 'X-Forwarded-For: 198.51.100.{}' $API/v1/tariff/8517.62.30 | sort | uniq -c
  ```
- [ ] Visitors are counted apart. While that command runs on your laptop, open `$API/v1/tariff/8517.62.30` on a phone with Wi-Fi off. It should answer. "Too many requests" there means everyone shares one allowance: fix `CLEARPATH_CLIENT_IP_HEADER`.
- [ ] `$SITE/app/declaration/bill-of-entry/` says "Worked out by the ClearPath API" under the title.
- [ ] The reader you chose is the one that answers. From `backend/`, this prints its name and any warnings. `local` with a `backup-reader` warning means the key is missing or was refused. With an AI reader it costs one document:
  ```bash
  curl -s -F file=@eval/documents/clean-01-router-earbuds.pdf $API/v1/extract \
    | python3 -c 'import json, sys; d = json.load(sys.stdin)["data"]; print(d["reader"], d["issues"])'
  ```
- [ ] It doesn't sleep. Leave it alone for 30 minutes, then `curl -s -o /dev/null -w '%{time_total}\n' $API/health` answers in about a second or less.
- [ ] The host's memory graph stays well under 1 GB after a full run through the site.

If a deploy goes wrong, redeploy the previous one from the host's Deployments list. If the API is down, the site says so and shows the sample results.

## Deploying again

Neither host is connected to GitHub, so merging to `main` changes nothing online. Deploy from a clean copy of `main`, so that no local file such as `.env` is uploaded:

```bash
git fetch origin
rm -rf /tmp/cp && mkdir /tmp/cp && git archive origin/main | tar -x -C /tmp/cp
(cd /tmp/cp/backend && railway up --service api --detach)   # the API, once linked: railway link
(cd /tmp/cp && vercel link --yes --project clearpath && rm -f .env.local && vercel deploy --prod)
```

Wait for the API to answer `/health` before you check the site. `vercel link` writes a token into `.env.local`; the command deletes it before uploading.

## On a laptop, with Wi-Fi off

`docker-compose.yml` runs the API and the website on one machine, reachable only from that machine.

```bash
docker compose build     # needs the internet, once: packages, base images and the fonts
docker compose up -d     # no internet needed; open http://localhost:3000
docker compose down
```

After the build nothing is downloaded: the fonts, the tariff and the model are inside the images. Build again after every change to the code. If port 8000 or 3000 is taken, put `API_PORT=8010 WEB_PORT=3010` in front of **both** `build` and `up`, because the site holds the API's address.

Before Demo Day, build on the demo laptop, turn Wi-Fi off, restart Docker, and go through the whole demo.

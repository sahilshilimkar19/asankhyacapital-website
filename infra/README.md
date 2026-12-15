# AWS hosting for asankhyacapital.com

Everything is one CloudFormation stack, [`website.yaml`](website.yaml), deployed in `ap-south-1` with stack
tags `Project=asankhyacapital-website` and `Environment=production`.

| Output | Value |
|---|---|
| Stack | `asankhyacapital-website` (account 465148833538, ap-south-1) |
| S3 bucket (private, OAC only) | `asankhyacapital-website-465148833538` |
| CloudFront distribution | `EGPXBGM0TEQ3O`, `d22gnksqgbwze0.cloudfront.net` |
| Route 53 hosted zone | `Z02567333LRUKTLD6VSAC` |
| Route 53 nameservers | `ns-995.awsdns-60.net`, `ns-49.awsdns-06.com`, `ns-1623.awsdns-10.co.uk`, `ns-1134.awsdns-13.org` |
| GitHub deploy role | `arn:aws:iam::465148833538:role/asankhyacapital-website-deploy` (main branch only, via OIDC) |

## Files

- `website.yaml`: bucket, CloudFront (function, security headers, 404 mapping), Route 53 zone and records, OIDC deploy role.
- `clean-urls-function.js`: the viewer-request function, also inlined in `website.yaml`.
- `clean-urls-function.test.mjs`: `node infra/clean-urls-function.test.mjs` checks the rules and that both copies match.
- `smoke-test.sh`: checks a live endpoint against the migration acceptance criteria.
- `../.github/workflows/deploy.yml`: build + S3 sync + invalidation. Manual (`workflow_dispatch`) until cutover.

## Updating the stack

From AWS CloudShell in ap-south-1, after uploading `website.yaml`:

```bash
aws cloudformation deploy --stack-name asankhyacapital-website --template-file website.yaml \
  --capabilities CAPABILITY_NAMED_IAM --region ap-south-1 \
  --tags Project=asankhyacapital-website Environment=production \
  --parameter-overrides <Name>=<value> ...
```

Parameters you don't pass keep their current values. The hosted zone and bucket have `DeletionPolicy: Retain`.
**Never delete and recreate the hosted zone**: it would get new nameservers and the domain would stop resolving.

## Remaining migration steps

1. **Nameserver switch (owner, at GoDaddy).** Waits on the Zoho DKIM confirmation. Route 53 already answers
   exactly like GoDaddy (A, www, MX, TXT, email CNAME, autodiscover SRV were compared on 2026-12-04).
   Before cutover, `www` is an A record to the Vercel IP rather than a CNAME to the apex; it resolves the same.
   Check propagation: `nslookup -type=NS asankhyacapital.com 8.8.8.8` should list the `awsdns` servers.
2. **Certificate.** [`certificate.yaml`](certificate.yaml) is its own stack, `asankhyacapital-certificate`,
   in **us-east-1**, because CloudFront only accepts certificates from there. It requests the ACM certificate
   for `asankhyacapital.com` and `www`, and creates the DNS-validation CNAMEs in Route 53 itself. Keep those
   CNAMEs forever: ACM needs them to auto-renew.
   ```bash
   aws cloudformation deploy --stack-name asankhyacapital-certificate --template-file certificate.yaml \
     --region us-east-1 --tags Project=asankhyacapital-website Environment=production
   ```
   Then redeploy `website.yaml` with `CertificateArn=<arn>`. This adds the custom domains to CloudFront but
   doesn't move traffic yet.
   Test with `infra/smoke-test.sh https://asankhyacapital.com --resolve asankhyacapital.com:443:<edge-ip> --resolve www.asankhyacapital.com:443:<edge-ip>`.
3. **Cutover.** Redeploy with `WebsiteTarget=cloudfront`. The apex and www records switch in place to alias
   A/AAAA records pointing at CloudFront. Run `infra/smoke-test.sh`. Add `push: branches: [main]` to
   `deploy.yml`. Rollback: redeploy with `WebsiteTarget=vercel`.
4. **After sign-off.** Redeploy with `KeepLegacyGoDaddyRecords=false` (owner approved), and have the owner
   decommission Vercel. Then remove `vercel.json`, `deploy.ps1`, `setup-clean-urls.ps1`, and update
   `DEPLOY.md` and `README.md`.

## Zoho DKIM (if the owner sets it up)

Add a TXT record `<selector>._domainkey.asankhyacapital.com` to `website.yaml`. Values longer than 255
characters must be split into several quoted strings within one record.

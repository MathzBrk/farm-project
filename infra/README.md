# Infrastructure

The Cloudflare R2 buckets that keep the animals' photos, described with [Terraform](https://developer.hashicorp.com/terraform/install). Only a developer applies it, from their computer; CI checks the files and never applies.

| Folder                    | Bucket                          | Who may send and read from a browser |
| ------------------------- | ------------------------------- | ------------------------------------ |
| `environments/dev`        | `family-herd-photos-dev`        | `http://localhost:5173`              |
| `environments/production` | `family-herd-photos-production` | The address of the app, asked        |

Each folder has its own state, so a command in one never changes the other.

## Apply

1. In the Cloudflare panel, create an API token with one permission: **Account → Workers R2 Storage → Edit**.
2. Give the credentials to the terminal. `read -rs` keeps the token out of the screen and of the history:

   ```sh
   read -rs CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN
   export TF_VAR_account_id=<account id>
   ```

3. Apply, and read the plan before answering `yes`:

   ```sh
   cd infra/environments/dev
   terraform init
   terraform apply
   ```

4. On the R2 page, create the key of the API: **Object Read & Write**, limited to that bucket. It is not the token of step 1, and it is not made here because Terraform would write the secret in its state.

## What stays out of git

- The token, the keys and the account id.
- The state (`terraform.tfstate`). It stays in the folder of each environment: keep a copy somewhere safe. If it is lost, import the bucket and apply again, which writes the CORS rule again:

  ```sh
  terraform import module.photo_bucket.cloudflare_r2_bucket.photos '<account id>/<bucket name>/default'
  ```

`.terraform.lock.hcl` does go into git: it fixes the version of the provider.

## Destroying a bucket

Terraform refuses, because the photos have no other copy. To do it on purpose, remove `prevent_destroy` in `modules/photo-bucket/main.tf` and empty the bucket in the Cloudflare panel: a bucket with files cannot be destroyed either.

## Check

`pnpm check:infra` checks the format and the files, without credentials. It needs Terraform installed, so it is not part of `pnpm check`; CI runs it.

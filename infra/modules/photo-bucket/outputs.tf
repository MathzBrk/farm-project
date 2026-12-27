output "api_env" {
  description = "The two settings of the API that are not secret."
  value = {
    R2_ENDPOINT = "https://${var.account_id}.r2.cloudflarestorage.com"
    R2_BUCKET   = cloudflare_r2_bucket.photos.name
  }
}

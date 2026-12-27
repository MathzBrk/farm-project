terraform {
  required_providers {
    cloudflare = {
      source = "cloudflare/cloudflare"
    }
  }
}

# Private: it has no r2.dev address and no custom domain, so a file only opens with an address
# signed by the API. The location is left to Cloudflare, which has no option in South America.
resource "cloudflare_r2_bucket" "photos" {
  account_id = var.account_id
  name       = var.name

  lifecycle {
    prevent_destroy = true
  }
}

# The phone sends and reads the files itself, so the browser needs permission for the app's address.
resource "cloudflare_r2_bucket_cors" "photos" {
  account_id  = var.account_id
  bucket_name = cloudflare_r2_bucket.photos.name

  rules = [{
    id = "app"
    allowed = {
      methods = ["GET", "PUT"]
      origins = var.app_origins
      headers = ["content-type"]
    }
    max_age_seconds = 3600
  }]
}

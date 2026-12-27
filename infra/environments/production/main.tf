terraform {
  required_version = ">= 1.17, < 2.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }
}

# The token comes from CLOUDFLARE_API_TOKEN.
provider "cloudflare" {}

variable "account_id" {
  description = "Cloudflare account that owns the bucket."
  type        = string
}

# No default: the address of the app is not decided yet.
variable "app_origin" {
  description = "Address where the family opens the app, like https://app.example.com."
  type        = string
}

module "photo_bucket" {
  source = "../../modules/photo-bucket"

  account_id  = var.account_id
  name        = "family-herd-photos-production"
  app_origins = [var.app_origin]
}

output "api_env" {
  description = "Copy to the settings of the API on the server."
  value       = module.photo_bucket.api_env
}

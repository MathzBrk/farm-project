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

module "photo_bucket" {
  source = "../../modules/photo-bucket"

  account_id  = var.account_id
  name        = "family-herd-photos-dev"
  app_origins = ["http://localhost:5173"]
}

output "api_env" {
  description = "Copy to apps/api/.env."
  value       = module.photo_bucket.api_env
}

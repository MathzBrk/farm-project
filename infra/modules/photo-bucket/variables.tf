variable "account_id" {
  description = "Cloudflare account that owns the bucket."
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.account_id))
    error_message = "The account id has 32 characters, from 0 to 9 and from a to f."
  }
}

variable "name" {
  description = "Name of the bucket."
  type        = string
}

variable "app_origins" {
  description = "Addresses where the app opens, without a path or a final slash."
  type        = list(string)

  validation {
    condition = length(var.app_origins) > 0 && alltrue([
      for origin in var.app_origins : can(regex("^https?://[^/*]+$", origin))
    ])
    error_message = "Give at least one address like https://app.example.com, without a final slash or \"*\"."
  }
}

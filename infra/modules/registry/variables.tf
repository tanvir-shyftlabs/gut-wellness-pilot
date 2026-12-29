variable "name" {
  description = "Project slug; names every resource."
  type        = string
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,40}$", var.name))
    error_message = "name must start with a letter: lowercase letters, digits and hyphens, at most 41 characters."
  }
}

variable "project_id" {
  description = "GCP project id."
  type        = string
}

variable "region" {
  description = "GCP region."
  type        = string
}

variable "tags" {
  description = "Labels on every resource (keys and values are lowercased)."
  type        = map(string)
  default     = {}
}

variable "keep_images" {
  description = "How many images to keep; older ones are cleaned up."
  type        = number
  default     = 20
}

variable "kms_key_name" {
  description = "Cloud KMS key (in region) encrypting the repository; null uses Google-managed keys."
  type        = string
  default     = null
}

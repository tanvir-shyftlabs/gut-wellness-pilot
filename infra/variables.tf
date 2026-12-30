variable "project" {
  description = "Project slug; names every resource."
  type        = string
}

variable "region" {
  description = "Cloud region (Azure: location)."
  type        = string
}

variable "project_id" {
  description = "GCP project id."
  type        = string
}

variable "tags" {
  description = "Tags on every resource (GCP: labels), for cost and usage reports. Set per environment."
  type        = map(string)
  default     = {}
}

variable "allow_destroy" {
  description = "Lift deletion protection; only Atlas's destroy sets it, just before tearing down."
  type        = bool
  default     = false
}

variable "image" {
  description = "Container image; the deploy workflow pushes the real one."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

# AI-Pilot [AAP-839]: notification email for monitoring alerts
variable "alert_email" {
  description = "Email for alert notifications. Alerts deploy but notify nobody until `alert_email` is set. Set it in the tfvars file."
  type        = string
  default     = ""

  validation {
    condition     = var.alert_email == "" || can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email must be empty or a valid email address."
  }
}

# AI-Pilot [AAP-839]: billing account id for the budget
variable "billing_account" {
  description = "Billing account id (XXXXXX-XXXXXX-XXXXXX). Budget is not created until `billing_account` is set. Set it in the tfvars file."
  type        = string
  default     = ""

  validation {
    condition     = var.billing_account == "" || can(regex("^[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{6}$", var.billing_account))
    error_message = "billing_account must be empty or look like XXXXXX-XXXXXX-XXXXXX."
  }
}

# AI-Pilot [AAP-839]: switch for the monthly budget
variable "create_budget" {
  description = "Create the monthly budget when `billing_account` is also set."
  type        = bool
  default     = true
}

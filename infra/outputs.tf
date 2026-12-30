output "cloud_run" {
  description = "Outputs of the web-service module."
  value       = module.cloud_run
}

output "artifact_registry" {
  description = "Outputs of the registry module."
  value       = module.artifact_registry
}

# AI-Pilot [AAP-848]: study and admin service outputs (URL feeds WITHDRAW_API_URL)
output "cloud_run_study" {
  description = "Outputs of the web-service module for the study service."
  value       = module.cloud_run_study
}

output "cloud_run_admin" {
  description = "Outputs of the web-service module for the admin service."
  value       = module.cloud_run_admin
}

output "cloud_run" {
  description = "Outputs of the web-service module."
  value       = module.cloud_run
}

output "artifact_registry" {
  description = "Outputs of the registry module."
  value       = module.artifact_registry
}

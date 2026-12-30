# AI-Pilot [AAP-839]: monitoring for the provisioned Cloud Run service.
# Raw resources (no catalog module exists for monitoring). Everything here extends
# module.cloud_run (google_cloud_run_v2_service) and is additive only.
# Thresholds are estimates to confirm. With alert_email unset, policies notify nobody.

locals {
  service_filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${module.cloud_run.service_name}\""
  channel_ids    = google_monitoring_notification_channel.email[*].id
}

# Extends module.cloud_run: notification target for its alerts.
resource "google_monitoring_notification_channel" "email" {
  count        = var.alert_email != "" ? 1 : 0
  project      = var.project_id
  display_name = "${var.project} alerts email"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }
}

# Extends module.cloud_run: probes GET /health on the service URL.
resource "google_monitoring_uptime_check_config" "health" {
  project      = var.project_id
  display_name = "${var.project} uptime /health"
  period       = "60s"
  timeout      = "10s"

  http_check {
    path         = "/health"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = trimprefix(module.cloud_run.url, "https://")
    }
  }
}

# Extends module.cloud_run: alert when the /health uptime check fails.
resource "google_monitoring_alert_policy" "uptime" {
  project               = var.project_id
  display_name          = "Uptime /health failing"
  combiner              = "OR"
  notification_channels = local.channel_ids

  conditions {
    display_name = "Uptime check failing for 5 min"
    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.labels.check_id=\"${google_monitoring_uptime_check_config.health.uptime_check_id}\" AND resource.type=\"uptime_url\""
      comparison      = "COMPARISON_LT"
      threshold_value = 1
      duration        = "300s"
      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }
      trigger {
        count = 1
      }
    }
  }

  documentation {
    content   = "`/health` is failing for 5 min. DevOps owner: open the service in Cloud Run, check the latest revision logs, then roll back with the Rollback commands in docs/DEPLOY.md."
    mime_type = "text/markdown"
  }
}

# Extends module.cloud_run: 5xx share of requests.
resource "google_monitoring_alert_policy" "error_5xx_ratio" {
  project               = var.project_id
  display_name          = "5xx ratio above 5%"
  combiner              = "OR"
  notification_channels = local.channel_ids

  conditions {
    display_name = "5xx ratio above 5% for 5 min"
    condition_threshold {
      filter             = "${local.service_filter} AND metric.type=\"run.googleapis.com/request_count\" AND metric.labels.response_code_class=\"5xx\""
      denominator_filter = "${local.service_filter} AND metric.type=\"run.googleapis.com/request_count\""
      comparison         = "COMPARISON_GT"
      threshold_value    = 0.05
      duration           = "300s"
      aggregations {
        alignment_period     = "60s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
      }
      denominator_aggregations {
        alignment_period     = "60s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
      }
      trigger {
        count = 1
      }
    }
  }

  documentation {
    content   = "5xx above 5% for 5 min. DevOps owner: check the latest revision logs, then roll back with the Rollback commands in docs/DEPLOY.md."
    mime_type = "text/markdown"
  }
}

# Extends module.cloud_run: /api/report latency from the per-request log line
# (Cloud Run request metrics have no path label). Reads only route and durationMs.
resource "google_logging_metric" "report_latency" {
  project     = var.project_id
  name        = "${var.project}-report-latency"
  description = "/api/report request duration in ms"
  filter      = "${local.service_filter} AND jsonPayload.route=\"/api/report\" AND jsonPayload.durationMs:*"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "DISTRIBUTION"
    unit        = "ms"
  }

  value_extractor = "EXTRACT(jsonPayload.durationMs)"

  bucket_options {
    exponential_buckets {
      num_finite_buckets = 30
      growth_factor      = 1.5
      scale              = 10
    }
  }
}

# Extends module.cloud_run: p95 of /api/report duration.
resource "google_monitoring_alert_policy" "report_p95_latency" {
  project               = var.project_id
  display_name          = "/api/report p95 latency above 40 s"
  combiner              = "OR"
  notification_channels = local.channel_ids

  conditions {
    display_name = "/api/report p95 above 40 s for 10 min"
    condition_threshold {
      filter          = "metric.type=\"logging.googleapis.com/user/${google_logging_metric.report_latency.name}\" AND resource.type=\"cloud_run_revision\""
      comparison      = "COMPARISON_GT"
      threshold_value = 40000
      duration        = "600s"
      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_PERCENTILE_95"
      }
      trigger {
        count = 1
      }
    }
  }

  documentation {
    content   = "`/api/report` p95 above 40 s for 10 min. On-call engineer: check the model call latency in the latest revision logs; DevOps owner rolls back if a new revision caused it."
    mime_type = "text/markdown"
  }
}

# Extends module.cloud_run: counts the cap_global log line from report-limits.
# Reads only errorCode.
resource "google_logging_metric" "cap_global" {
  project     = var.project_id
  name        = "${var.project}-cap-global"
  description = "Requests rejected with errorCode cap_global"
  filter      = "${local.service_filter} AND jsonPayload.errorCode=\"cap_global\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

# Extends module.cloud_run: alert on any cap_global occurrence.
resource "google_monitoring_alert_policy" "cap_global" {
  project               = var.project_id
  display_name          = "cap_global hit"
  combiner              = "OR"
  notification_channels = local.channel_ids

  conditions {
    display_name = "Any cap_global log entry"
    condition_threshold {
      filter          = "metric.type=\"logging.googleapis.com/user/${google_logging_metric.cap_global.name}\" AND resource.type=\"cloud_run_revision\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "0s"
      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
      trigger {
        count = 1
      }
    }
  }

  documentation {
    content   = "The global report cap was hit (`cap_global`). DevOps owner: check usage and cost, then set `REAL_USER_TESTING_ENABLED=false` through `APP_ENV` and redeploy if spend is spiking."
    mime_type = "text/markdown"
  }
}

# Extends module.cloud_run: monthly spend for the project. Needs billing_account
# and the billingbudgets.googleapis.com API.
resource "google_billing_budget" "monthly" {
  count           = var.create_budget && var.billing_account != "" ? 1 : 0
  billing_account = var.billing_account
  display_name    = "${var.project} monthly budget"

  budget_filter {
    projects = ["projects/${var.project_id}"]
  }

  amount {
    specified_amount {
      currency_code = "INR"
      units         = "5000"
    }
  }

  threshold_rules {
    threshold_percent = 0.5
    spend_basis       = "CURRENT_SPEND"
  }
  threshold_rules {
    threshold_percent = 0.9
    spend_basis       = "CURRENT_SPEND"
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "CURRENT_SPEND"
  }

  dynamic "all_updates_rule" {
    for_each = length(local.channel_ids) > 0 ? [1] : []
    content {
      monitoring_notification_channels = local.channel_ids
    }
  }
}

variable "region" {
  description = "AWS region (confirmed: ap-southeast-1)"
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Project name used in resource names and tags"
  type        = string
  default     = "learnhub"
}

variable "environment" {
  description = "Deployment environment name"
  type        = string
  default     = "dev"
}

variable "vpc_cidr" {
  description = "CIDR block of the dedicated LearnHub VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "subnet_cidr" {
  description = "CIDR block of the public subnet"
  type        = string
  default     = "10.20.1.0/24"
}

variable "availability_zone" {
  description = "Availability zone for the public subnet and EC2 instance"
  type        = string
  default     = "ap-southeast-1a"
}

variable "instance_type" {
  description = "EC2 instance type (configurable; t3.large = 2 vCPU / 8 GiB)"
  type        = string
  default     = "t3.large"
}

variable "disk_size_gb" {
  description = "Root EBS volume size in GB (gp3, encrypted)"
  type        = number
  default     = 30
}

variable "ami_id" {
  description = "Optional explicit AMI ID. Leave empty to use the latest Ubuntu 24.04 LTS AMI."
  type        = string
  default     = ""
}

variable "key_name" {
  description = "AWS key pair name (value of SSH_KEY_NAME in .secrets/secrets.env)"
  type        = string
}

variable "ssh_public_key_path" {
  description = "Path to the locally generated public key. Only the public key is ever sent to AWS."
  type        = string
  default     = "../.secrets/learnhub-ec2.pub"
}

variable "my_ip_cidr" {
  description = "Your current public IP in CIDR notation (/32). Restricts Grafana (30030) and Prometheus (30090)."
  type        = string
}

variable "ssh_allowed_cidr" {
  description = "CIDR allowed to reach SSH (22). 0.0.0.0/0 allows GitHub-hosted CI runners to deploy."
  type        = string
  default     = "0.0.0.0/0"
}

variable "app_node_port" {
  description = "Public NodePort for the LearnHub frontend"
  type        = number
  default     = 30080
}

variable "grafana_node_port" {
  description = "NodePort for Grafana (restricted to my_ip_cidr)"
  type        = number
  default     = 30030
}

variable "prometheus_node_port" {
  description = "NodePort for Prometheus (restricted to my_ip_cidr)"
  type        = number
  default     = 30090
}

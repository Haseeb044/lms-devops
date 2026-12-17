# Security group: the only ingress paths into the EC2 host.
#   22    - SSH: 0.0.0.0/0 so GitHub-hosted CI runners can deploy (see docs/SECURITY.md)
#   30080 - LearnHub app NodePort: public
#   30030 - Grafana NodePort: restricted to my current public IP
#   30090 - Prometheus NodePort: restricted to my current public IP
#   PostgreSQL (5432) is NEVER exposed; it stays inside the cluster.

resource "aws_security_group" "learnhub" {
  name        = "${local.name_prefix}-sg"
  description = "LearnHub EC2 security group - app public, monitoring restricted to admin IP, no database access"
  vpc_id      = aws_vpc.learnhub.id

  ingress {
    description = "SSH for Ansible and CI/CD deployment"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_allowed_cidr]
  }

  ingress {
    description = "LearnHub application (frontend NodePort)"
    from_port   = var.app_node_port
    to_port     = var.app_node_port
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Grafana (restricted to admin public IP)"
    from_port   = var.grafana_node_port
    to_port     = var.grafana_node_port
    protocol    = "tcp"
    cidr_blocks = ["${var.my_ip_cidr}"]
  }

  ingress {
    description = "Prometheus (restricted to admin public IP)"
    from_port   = var.prometheus_node_port
    to_port     = var.prometheus_node_port
    protocol    = "tcp"
    cidr_blocks = ["${var.my_ip_cidr}"]
  }

  egress {
    description = "Allow all outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-sg"
  }
}

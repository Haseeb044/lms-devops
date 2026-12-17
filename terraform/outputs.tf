output "instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.learnhub.id
}

output "public_ip" {
  description = "Elastic IP address of the LearnHub host"
  value       = aws_eip.learnhub.public_ip
}

output "public_dns" {
  description = "Public DNS name of the instance"
  value       = aws_instance.learnhub.public_dns
}

output "private_ip" {
  description = "Private IP address inside the VPC"
  value       = aws_instance.learnhub.private_ip
}

output "ssh_user" {
  description = "SSH user for the Ubuntu AMI"
  value       = "ubuntu"
}

output "ssh_command" {
  description = "Example SSH command (private key lives in .secrets/, never in git)"
  value       = "ssh -i .secrets/learnhub-ec2 ubuntu@${aws_eip.learnhub.public_ip}"
}

output "app_url" {
  description = "Public LearnHub application URL"
  value       = "http://${aws_eip.learnhub.public_ip}:${var.app_node_port}"
}

output "grafana_url" {
  description = "Grafana URL (reachable only from my_ip_cidr)"
  value       = "http://${aws_eip.learnhub.public_ip}:${var.grafana_node_port}"
}

output "prometheus_url" {
  description = "Prometheus URL (reachable only from my_ip_cidr)"
  value       = "http://${aws_eip.learnhub.public_ip}:${var.prometheus_node_port}"
}

output "vpc_id" {
  description = "Dedicated LearnHub VPC ID"
  value       = aws_vpc.learnhub.id
}

output "subnet_id" {
  description = "Public subnet ID"
  value       = aws_subnet.public.id
}

output "security_group_id" {
  description = "LearnHub security group ID"
  value       = aws_security_group.learnhub.id
}

output "instance_type" {
  description = "EC2 instance type"
  value       = aws_instance.learnhub.instance_type
}

output "ami_id" {
  description = "AMI used for the instance"
  value       = aws_instance.learnhub.ami
}

output "key_name" {
  description = "AWS key pair name"
  value       = aws_key_pair.learnhub.key_name
}

# Start after Migrate.py --apply. One worker keeps bounded background jobs local.
bind = '127.0.0.1:5500'
workers = 1
worker_class = 'gthread'
threads = 4
timeout = 45
graceful_timeout = 30
keepalive = 2
limit_request_line = 8192
limit_request_fields = 80
limit_request_field_size = 8192
forwarded_allow_ips = ''
accesslog = '-'
# Exclude URL/query/user-agent/cookie data from access logs.
access_log_format = '%(t)s %(m)s %(s)s %(L)s'
errorlog = '-'
capture_output = True

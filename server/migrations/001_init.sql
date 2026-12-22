CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('staff','admin') NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE settings (
  k VARCHAR(64) PRIMARY KEY,
  v JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(40) NOT NULL,
  target VARCHAR(60) NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_audit_time (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE site_logo (
  id TINYINT NOT NULL PRIMARY KEY,
  mime VARCHAR(50) NOT NULL,
  data MEDIUMBLOB NOT NULL,
  updated_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(120) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  sort INT NOT NULL DEFAULT 0,
  -- The monitor on the Uptime Kuma status page. NULL: always set by hand.
  monitor_id INT NULL,
  -- Set by hand; wins over Kuma until cleared.
  manual_state ENUM('working','problem','maintenance') NULL,
  auto_state ENUM('working','problem','maintenance') NULL,
  auto_checked_at DATETIME(3) NULL,
  -- What was last shown, and since when.
  state ENUM('working','problem','maintenance','unknown') NOT NULL DEFAULT 'unknown',
  state_since DATETIME(3) NULL,
  alerted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE service_days (
  service_id INT NOT NULL,
  day DATE NOT NULL,
  ok_checks INT NOT NULL DEFAULT 0,
  bad_checks INT NOT NULL DEFAULT 0,
  maint_checks INT NOT NULL DEFAULT 0,
  PRIMARY KEY (service_id, day),
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE service_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  service_id INT NOT NULL,
  state ENUM('working','problem','maintenance','unknown') NOT NULL,
  previous ENUM('working','problem','maintenance','unknown') NULL,
  at DATETIME(3) NOT NULL,
  INDEX idx_events_time (at),
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code CHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  -- NULL service: "not sure", or the service was deleted (its name is kept).
  service_id INT NULL,
  service_name VARCHAR(60) NULL,
  category_id VARCHAR(60) NOT NULL,
  category_en VARCHAR(60) NOT NULL,
  name VARCHAR(60) NULL,
  title VARCHAR(90) NOT NULL,
  status ENUM('received','fixing','solved') NOT NULL DEFAULT 'received',
  -- 1: the visitor wrote last and staff have not answered yet.
  waiting TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  fixing_at DATETIME(3) NULL,
  solved_at DATETIME(3) NULL,
  INDEX idx_reports_status (status, updated_at),
  INDEX idx_reports_created (created_at),
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE report_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_id INT NOT NULL,
  kind ENUM('visitor','staff','note') NOT NULL,
  user_id INT NULL,
  author VARCHAR(100) NULL,
  body TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE report_files (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_id INT NOT NULL,
  mime VARCHAR(20) NOT NULL,
  bytes INT NOT NULL,
  data MEDIUMBLOB NOT NULL,
  created_at DATETIME(3) NOT NULL,
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4

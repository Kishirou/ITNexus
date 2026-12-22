CREATE TABLE incidents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(90) NOT NULL,
  status ENUM('looking','fixing','solved') NOT NULL DEFAULT 'looking',
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  started_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  solved_at DATETIME(3) NULL,
  INDEX idx_incidents_status (status, started_at),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE incident_services (
  incident_id INT NOT NULL,
  service_id INT NOT NULL,
  PRIMARY KEY (incident_id, service_id),
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE incident_updates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  incident_id INT NOT NULL,
  status ENUM('looking','fixing','solved') NOT NULL,
  body TEXT NOT NULL,
  user_id INT NULL,
  author VARCHAR(100) NULL,
  created_at DATETIME(3) NOT NULL,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE incident_affected (
  incident_id INT NOT NULL,
  visitor CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (incident_id, visitor),
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
-- incident_moved: connecting it to the incident is what changed it from "received" to "being fixed".
ALTER TABLE reports ADD COLUMN incident_id INT NULL, ADD COLUMN incident_moved TINYINT(1) NOT NULL DEFAULT 0, ADD CONSTRAINT fk_reports_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL;
--
-- trust_from: failed checks from before this moment were part of maintenance and do not count.
ALTER TABLE services ADD COLUMN trust_from DATETIME(3) NULL;
--
CREATE TABLE maintenance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(90) NOT NULL,
  body VARCHAR(1000) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  created_by INT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NULL,
  INDEX idx_maintenance_ends (ends_at),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE maintenance_services (
  maintenance_id INT NOT NULL,
  service_id INT NOT NULL,
  PRIMARY KEY (maintenance_id, service_id),
  FOREIGN KEY (maintenance_id) REFERENCES maintenance(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE guides (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title_id VARCHAR(90) NOT NULL,
  title_en VARCHAR(90) NULL,
  -- NULL: for all services.
  service_id INT NULL,
  -- The Indonesian name of a problem category. NULL: suggested for any problem.
  category VARCHAR(60) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE guide_pictures (
  id INT AUTO_INCREMENT PRIMARY KEY,
  guide_id INT NOT NULL,
  mime VARCHAR(20) NOT NULL,
  bytes INT NOT NULL,
  data MEDIUMBLOB NOT NULL,
  created_at DATETIME(3) NOT NULL,
  FOREIGN KEY (guide_id) REFERENCES guides(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE guide_steps (
  guide_id INT NOT NULL,
  pos INT NOT NULL,
  text_id VARCHAR(1000) NOT NULL,
  text_en VARCHAR(1000) NULL,
  picture_id INT NULL,
  PRIMARY KEY (guide_id, pos),
  FOREIGN KEY (guide_id) REFERENCES guides(id) ON DELETE CASCADE,
  FOREIGN KEY (picture_id) REFERENCES guide_pictures(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--
CREATE TABLE guide_helped (
  guide_id INT NOT NULL,
  visitor CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (guide_id, visitor),
  FOREIGN KEY (guide_id) REFERENCES guides(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4

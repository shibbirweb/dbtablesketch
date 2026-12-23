CREATE TABLE `_join_Group_User` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `r1` int(10) unsigned NOT NULL,
  `r2` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `auth_group` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `name` varchar(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `auth_permission` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `permission` varchar(255) NOT NULL,
  `groupID` int(10) unsigned DEFAULT NULL,
  `userID` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `auth_permission_permission_userID` (`permission`,`userID`),
  UNIQUE KEY `auth_permission_permission_groupID` (`permission`,`groupID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `auth_user` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `username` varchar(40) NOT NULL,
  `salt` varchar(32) NOT NULL,
  `password` varchar(64) NOT NULL,
  `forcePasswordChange` tinyint(1) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `auth_user_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `DBCacheItem` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `namespace` varchar(255) NOT NULL,
  `cacheID` varchar(255) NOT NULL,
  `data` mediumblob NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `DBCacheItem_namespace_cacheID` (`namespace`,`cacheID`),
  KEY `DBCacheItem_namespace` (`namespace`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `Developer` (
  `user` int(11) NOT NULL,
  `project` int(11) NOT NULL,
  PRIMARY KEY (`user`,`project`),
  KEY `Developer_project` (`project`),
  CONSTRAINT `Developer_projectObj` FOREIGN KEY (`project`) REFERENCES `Project` (`id`) ON DELETE CASCADE,
  CONSTRAINT `Developer_userObj` FOREIGN KEY (`user`) REFERENCES `User` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `Project` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` mediumtext NOT NULL,
  `description` mediumtext NOT NULL,
  `website` mediumtext NOT NULL,
  `license` mediumtext NOT NULL,
  `downloads` int(11) NOT NULL,
  `owner` int(11) NOT NULL,
  `version` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `Project_owner` (`owner`),
  KEY `Project_version` (`version`),
  CONSTRAINT `Project_ownerObj` FOREIGN KEY (`owner`) REFERENCES `User` (`id`) ON DELETE CASCADE,
  CONSTRAINT `Project_versionObj` FOREIGN KEY (`version`) REFERENCES `Version` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `Tag` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tag` mediumtext NOT NULL,
  `project` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `Tag_project` (`project`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `UFMailLog` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `created` datetime NOT NULL,
  `modified` datetime NOT NULL,
  `to` varchar(255) NOT NULL,
  `from` varchar(255) NOT NULL,
  `subject` varchar(255) NOT NULL,
  `date` datetime NOT NULL,
  `email` mediumblob NOT NULL,
  `numAttachments` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `User` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` mediumtext NOT NULL,
  `fullname` mediumtext NOT NULL,
  `email` mediumtext NOT NULL,
  `pass` mediumtext NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE `Version` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `major` int(11) NOT NULL,
  `minor` int(11) NOT NULL,
  `patch` int(11) NOT NULL,
  `preview` tinyint(3) unsigned DEFAULT NULL,
  `previewNum` int(11) DEFAULT NULL,
  `date` mediumtext NOT NULL,
  `comments` mediumtext NOT NULL,
  `downloads` int(11) NOT NULL,
  `documentation` mediumtext,
  `project` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `Version_project` (`project`),
  CONSTRAINT `Version_projectObj` FOREIGN KEY (`project`) REFERENCES `Project` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

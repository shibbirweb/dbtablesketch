-- Diagram
-- SQL for sqlserver, exported from DBTableSketch

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE TABLE [orders] (
  [id] int IDENTITY(100,5) NOT NULL,
  [code] nvarchar(40) NOT NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [returns] (
  [id] int NOT NULL,
  [number] decimal(18, 0) IDENTITY(-1,-2) NOT NULL,
  PRIMARY KEY ([id])
);

CREATE TABLE [visits] (
  [id] bigint IDENTITY(1,1) NOT NULL,
  PRIMARY KEY ([id])
);

GO

SET ANSI_NULLS ON
GO

CREATE TABLE [dbo].[Order Items] (
  [Id] [int] IDENTITY(1, 1) NOT NULL,
  [Name] nvarchar(200) NULL,
  [a]]b] int,
  CONSTRAINT [PK_Items] PRIMARY KEY CLUSTERED ([Id] ASC)
) ON [PRIMARY]
GO

UPDATE [dbo].[Order Items]
SET
  [Name] = N'it''s'
WHERE
  [Id] = @id
SELECT TOP 10
  [Id],
  CASE WHEN [Name] IS NULL THEN 0 ELSE 1 END AS named
FROM
  [dbo].[Order Items]
  CROSS APPLY dbo.parts([Id]) p
GO 2

CREATE PROCEDURE clean AS
BEGIN
    DELETE FROM #old;
    PRINT N'done'
END
GO

USE [Library]
GO
/****** Object:  User [library_app]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE USER [library_app] FOR LOGIN [library_app] WITH DEFAULT_SCHEMA=[dbo]
GO
/****** Object:  Schema [Lending]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE SCHEMA [Lending]
GO
/****** Object:  UserDefinedDataType [dbo].[PhoneNumber]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE TYPE [dbo].[PhoneNumber] FROM [varchar](25) NOT NULL
GO
/****** Object:  UserDefinedTableType [Lending].[BookIds]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE TYPE [Lending].[BookIds] AS TABLE(
	[BookId] [int] NOT NULL,
	PRIMARY KEY CLUSTERED 
(
	[BookId] ASC
)WITH (IGNORE_DUP_KEY = OFF)
)
GO
/****** Object:  UserDefinedFunction [Lending].[OpenLoans]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE FUNCTION [Lending].[OpenLoans] (@MemberId int)
RETURNS int
AS
BEGIN
	DECLARE @open int;
	SELECT @open = COUNT(*) FROM [Lending].[Loans] WHERE [MemberId] = @MemberId;
	RETURN @open;
END
GO
/****** Object:  Table [dbo].[Books]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Books](
	[Id] [int] IDENTITY(1,1) NOT FOR REPLICATION NOT NULL,
	[Isbn] [char](13) NOT NULL,
	[Title] [nvarchar](200) COLLATE Latin1_General_100_CI_AS NOT NULL,
	[Summary] [nvarchar](max) NULL,
	[Price] [decimal](8, 2) NULL,
	[IsLent] [bit] NOT NULL,
	[Shelf]  AS (left([Title],(1))) PERSISTED,
	[AddedOn]  AS (CONVERT([date],[AddedAt])),
	[AddedAt] [datetime2](3) NOT NULL,
	[RowGuid] [uniqueidentifier] ROWGUIDCOL  NOT NULL,
	[Version] [timestamp] NOT NULL,
	[a ]] b; -- GO] [int] SPARSE  NULL,
 CONSTRAINT [PK_Books] PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
 CONSTRAINT [UQ_Books_Isbn] UNIQUE NONCLUSTERED 
(
	[Isbn] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY] TEXTIMAGE_ON [PRIMARY]
GO
/****** Object:  Table [Lending].[Members]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [Lending].[Members](
	[Id] [bigint] IDENTITY(1000,10) NOT NULL,
	[FullName] [nvarchar](120) NOT NULL,
	[Phone] [dbo].[PhoneNumber] NOT NULL,
	[OtherPhone] [dbo].[PhoneNumber] NULL,
	[Email] [nvarchar](254) NULL,
	[LoginName] [sysname] NOT NULL,
	[Home] [geography] NULL,
	[Settings] [xml] NULL,
PRIMARY KEY CLUSTERED 
(
	[Id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY] TEXTIMAGE_ON [PRIMARY]
GO
/****** Object:  Table [Lending].[Loans]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [Lending].[Loans](
	[MemberId] [bigint] NOT NULL,
	[BookId] [int] NOT NULL,
	[LentAt] [datetimeoffset](0) NOT NULL,
	[DueOn] [date] NOT NULL,
	[ReturnedOn] [date] NULL,
	[Fee] [money] NOT NULL,
	[State] [varchar](10) NOT NULL,
 CONSTRAINT [PK_Loans] PRIMARY KEY CLUSTERED 
(
	[MemberId] ASC,
	[BookId] ASC,
	[LentAt] DESC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  View [Lending].[LateLoans]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE VIEW [Lending].[LateLoans]
AS
SELECT [MemberId], [BookId] FROM [Lending].[Loans] WHERE [ReturnedOn] IS NULL;
GO
SET IDENTITY_INSERT [dbo].[Books] ON 
GO
INSERT [dbo].[Books] ([Id], [Isbn], [Title], [Summary], [Price], [IsLent], [AddedAt], [RowGuid], [a ]] b; -- GO]) VALUES (1, N'9780000000001', N'It''s a first book', N'Two lines:
one more', CAST(12.50 AS Decimal(8, 2)), 0, CAST(N'2026-12-01T09:00:00.0000000' AS DateTime2), N'6f9619ff-8b86-d011-b42d-00c04fc964ff', NULL)
GO
SET IDENTITY_INSERT [dbo].[Books] OFF
GO
/****** Object:  Index [IX_Loans_BookId]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE NONCLUSTERED INDEX [IX_Loans_BookId] ON [Lending].[Loans]
(
	[BookId] ASC,
	[DueOn] DESC
)
INCLUDE([Fee]) WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, SORT_IN_TEMPDB = OFF, DROP_EXISTING = OFF, ONLINE = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
GO
SET ANSI_PADDING ON
GO
/****** Object:  Index [UX_Members_Email]    Script Date: 12/23/2026 10:15:00 AM ******/
CREATE UNIQUE NONCLUSTERED INDEX [UX_Members_Email] ON [Lending].[Members]
(
	[Email] ASC
)
WHERE ([Email] IS NOT NULL)
WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, SORT_IN_TEMPDB = OFF, IGNORE_DUP_KEY = OFF, DROP_EXISTING = OFF, ONLINE = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
GO
ALTER TABLE [dbo].[Books] ADD  CONSTRAINT [DF_Books_IsLent]  DEFAULT ((0)) FOR [IsLent]
GO
ALTER TABLE [dbo].[Books] ADD  CONSTRAINT [DF_Books_AddedAt]  DEFAULT (sysdatetime()) FOR [AddedAt]
GO
ALTER TABLE [dbo].[Books] ADD  DEFAULT (newsequentialid()) FOR [RowGuid]
GO
ALTER TABLE [Lending].[Members] ADD  DEFAULT (suser_sname()) FOR [LoginName]
GO
ALTER TABLE [Lending].[Loans] ADD  DEFAULT ((-1.5)) FOR [Fee]
GO
ALTER TABLE [Lending].[Loans] ADD  DEFAULT ('open') FOR [State]
GO
ALTER TABLE [Lending].[Loans]  WITH CHECK ADD  CONSTRAINT [FK_Loans_Books] FOREIGN KEY([BookId])
REFERENCES [dbo].[Books] ([Id])
ON UPDATE CASCADE
GO
ALTER TABLE [Lending].[Loans] CHECK CONSTRAINT [FK_Loans_Books]
GO
ALTER TABLE [Lending].[Loans]  WITH NOCHECK ADD  CONSTRAINT [FK_Loans_Members] FOREIGN KEY([MemberId])
REFERENCES [Lending].[Members] ([Id])
ON DELETE CASCADE
NOT FOR REPLICATION 
GO
ALTER TABLE [Lending].[Loans] NOCHECK CONSTRAINT [FK_Loans_Members]
GO
ALTER TABLE [Lending].[Loans]  WITH CHECK ADD  CONSTRAINT [CK_Loans_DueOn] CHECK  (([DueOn]>=CONVERT([date],[LentAt])))
GO
ALTER TABLE [Lending].[Loans] CHECK CONSTRAINT [CK_Loans_DueOn]
GO
ALTER TABLE [Lending].[Loans]  WITH CHECK ADD CHECK  (([State]='returned' OR [State]='open'))
GO
ALTER TABLE [Lending].[Loans] SET (LOCK_ESCALATION = AUTO)
GO
/****** Object:  StoredProcedure [Lending].[ReturnBook]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE PROCEDURE [Lending].[ReturnBook] @BookId int
AS
UPDATE [Lending].[Loans] SET [ReturnedOn] = GETDATE() WHERE [BookId] = @BookId;
CREATE TABLE #Returned ([BookId] int);
DROP TABLE #Returned;
GO
/****** Object:  Trigger [Lending].[LoansChanged]    Script Date: 12/23/2026 10:15:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TRIGGER [Lending].[LoansChanged] ON [Lending].[Loans]
AFTER INSERT
AS
BEGIN
	SET NOCOUNT ON;
	INSERT INTO [dbo].[Log] ([Text]) SELECT N'lent' FROM inserted;
END
GO
ALTER TABLE [Lending].[Loans] ENABLE TRIGGER [LoansChanged]
GO
EXEC sys.sp_addextendedproperty @name=N'MS_Description', @value=N'Everything about lending' , @level0type=N'SCHEMA',@level0name=N'Lending'
GO
EXEC sys.sp_addextendedproperty @name=N'MS_Description', @value=N'The library''s books' , @level0type=N'SCHEMA',@level0name=N'dbo', @level1type=N'TABLE',@level1name=N'Books'
GO
EXEC sys.sp_addextendedproperty @name=N'MS_Description', @value=N'As printed on the back,
without dashes' , @level0type=N'SCHEMA',@level0name=N'dbo', @level1type=N'TABLE',@level1name=N'Books', @level2type=N'COLUMN',@level2name=N'Isbn'
GO
EXEC sys.sp_addextendedproperty @name=N'MS_Description', @value=N'One loan at a time' , @level0type=N'SCHEMA',@level0name=N'Lending', @level1type=N'TABLE',@level1name=N'Loans', @level2type=N'CONSTRAINT',@level2name=N'PK_Loans'
GO
EXEC sys.sp_addextendedproperty @name=N'MS_DiagramPane1', @value=N'[0E232FF0-B466-11cf-A24F-00AA00A3EFFF, 1.00]' , @level0type=N'SCHEMA',@level0name=N'Lending', @level1type=N'VIEW',@level1name=N'LateLoans'
GO
USE [master]
GO
ALTER DATABASE [Library] SET  READ_WRITE 
GO

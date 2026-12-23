/****** Object:  Schema [ordering]    Script Date: 12/23/2026 10:20:00 AM ******/
CREATE SCHEMA [ordering]
GO
/****** Object:  Table [dbo].[customers]    Script Date: 12/23/2026 10:20:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[customers](
	[id] [uniqueidentifier] NOT NULL,
	[email] [nvarchar](254) NOT NULL,
	[display_name] [nvarchar](100) NULL,
	[created_at] [datetimeoffset](7) NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[id] ASC
)WITH (STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF),
 CONSTRAINT [UQ_customers_email] UNIQUE NONCLUSTERED 
(
	[email] ASC
)WITH (STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF)
)
GO
/****** Object:  Table [ordering].[orders]    Script Date: 12/23/2026 10:20:00 AM ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [ordering].[orders](
	[id] [bigint] IDENTITY(1,1) NOT NULL,
	[customer_id] [uniqueidentifier] NOT NULL,
	[total] [decimal](18, 2) NOT NULL,
	[details] [nvarchar](max) NULL,
	[valid_from] [datetime2](7) GENERATED ALWAYS AS ROW START HIDDEN NOT NULL,
	[valid_to] [datetime2](7) GENERATED ALWAYS AS ROW END HIDDEN NOT NULL,
 CONSTRAINT [PK_orders] PRIMARY KEY CLUSTERED 
(
	[id] ASC
)WITH (STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF),
	PERIOD FOR SYSTEM_TIME ([valid_from], [valid_to])
)
WITH
(
SYSTEM_VERSIONING = ON (HISTORY_TABLE = [ordering].[orders_history])
)
GO
CREATE NONCLUSTERED INDEX [IX_orders_customer_id] ON [ordering].[orders]
(
	[customer_id] ASC
)WITH (STATISTICS_NORECOMPUTE = OFF, DROP_EXISTING = OFF, ONLINE = OFF, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF)
GO
ALTER TABLE [dbo].[customers] ADD  DEFAULT (newid()) FOR [id]
GO
ALTER TABLE [dbo].[customers] ADD  DEFAULT (sysdatetimeoffset()) FOR [created_at]
GO
ALTER TABLE [ordering].[orders]  WITH CHECK ADD  CONSTRAINT [FK_orders_customers] FOREIGN KEY([customer_id])
REFERENCES [dbo].[customers] ([id])
ON DELETE CASCADE
GO
ALTER TABLE [ordering].[orders] CHECK CONSTRAINT [FK_orders_customers]
GO
ALTER TABLE [ordering].[orders]  WITH CHECK ADD  CONSTRAINT [CK_orders_details] CHECK  ((isjson([details])=(1)))
GO
ALTER TABLE [ordering].[orders] CHECK CONSTRAINT [CK_orders_details]
GO
EXEC sys.sp_addextendedproperty @name=N'MS_Description', @value=N'One row for each order' , @level0type=N'SCHEMA',@level0name=N'ordering', @level1type=N'TABLE',@level1name=N'orders'
GO

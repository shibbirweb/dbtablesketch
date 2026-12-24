SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[products](
	[id] [int] NOT NULL,
	[price] [decimal](10, 2) NOT NULL CHECK (([price]>(0))),
	[discount] [decimal](10, 2) NULL CONSTRAINT [positive_discount] CHECK ([discount]>=(0)),
	[max_price] [decimal](10, 2) NOT NULL,
	[status] [nvarchar](20) NOT NULL CHECK ([status]=N'it''s new' OR [status]=N'sold (out)'),
 CONSTRAINT [PK_products] PRIMARY KEY CLUSTERED ([id] ASC),
 CONSTRAINT [discount_below_price] CHECK (([discount]<[price])),
 CHECK ([max_price]>=[price])
)
GO
ALTER TABLE [dbo].[products]  WITH CHECK ADD  CONSTRAINT [max_price_limit] CHECK  (([max_price]<=(1000)))
GO
ALTER TABLE [dbo].[products] CHECK CONSTRAINT [max_price_limit]
GO

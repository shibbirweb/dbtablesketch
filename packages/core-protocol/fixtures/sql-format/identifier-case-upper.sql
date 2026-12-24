-- Orders of a shop
CREATE TABLE ORDERS (
  ID BIGINT unsigned NOT NULL AUTO_INCREMENT,
  USER_ID int,
  TOTAL decimal(10, 2) DEFAULT 0,
  PRIMARY KEY (ID),
  Constraint PAID CHECK (TOTAL >= 0)
);

Select
  U.ID,
  Count(*) AS ORDERS,
  sum(O.TOTAL - O.DISCOUNT) SPENT,
  CASE
    WHEN U.TIER = 'gold' THEN upper(U.NAME)
    ELSE U.NAME
  END LABEL
from
  USERS U
  LEFT JOIN ORDERS O ON O.USER_ID = U.ID
    AND O.TOTAL > 0
where
  U.STATE IN ('active', 'invited')
  and (
    U.CREATED_AT BETWEEN '2026-01-01' AND '2026-12-31'
    or U.ID = 1
  ) /* this year */
group by
  U.ID
order by
  SPENT DESC,
  U.ID
limit 10; -- the best ones

INSERT INTO TAGS (ID, NAME)
VALUES
  (1, 'new'),
  (2, 'sale');

UPDATE USERS
SET
  TIER = 'gold',
  UPDATED_AT = NOW()
WHERE
  ID IN (SELECT USER_ID FROM ORDERS WHERE TOTAL > 1000);

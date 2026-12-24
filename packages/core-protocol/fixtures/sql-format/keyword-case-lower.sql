-- Orders of a shop
create table orders (
  id BIGINT unsigned not null auto_increment,
  User_Id int,
  total decimal(10, 2) default 0,
  primary key (id),
  constraint paid check (total >= 0)
);

select
  u.Id,
  Count(*) as orders,
  sum(o.total - o.discount) spent,
  case
    when u.tier = 'gold' then upper(u.name)
    else u.name
  end label
from
  users u
  left join orders o on o.user_id = u.id
    and o.total > 0
where
  u.state in ('active', 'invited')
  and (
    u.created_at between '2026-01-01' and '2026-12-31'
    or u.id = 1
  ) /* this year */
group by
  u.id
order by
  spent desc,
  u.id
limit 10; -- the best ones

insert into tags (id, name)
values
  (1, 'new'),
  (2, 'sale');

update users
set
  tier = 'gold',
  updated_at = NOW()
where
  id in (select user_id from orders where total > 1000);

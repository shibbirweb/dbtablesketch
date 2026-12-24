// The words MySQL and MariaDB do not read as a plain name, for a column's name in a check (CO-20.6),
// from https://dev.mysql.com/doc/refman/8.4/en/keywords.html and
// https://mariadb.com/docs/server/reference/sql-structure/sql-language-structure/reserved-words
// (read 2026-12-24).

/** Words both databases reserve. */
export const mysqlAndMariadbReservedWords: ReadonlySet<string> = new Set(
  (
    "accessible add all alter analyze and as asc asensitive before between bigint binary blob " +
    "both by call cascade case change char character check collate column condition constraint " +
    "continue convert create cross current_date current_time current_timestamp current_user " +
    "cursor databases day_hour day_microsecond day_minute day_second dec decimal declare " +
    "default delayed delete desc describe deterministic distinct distinctrow div double drop " +
    "dual each else elseif enclosed escaped except exists exit explain false fetch float float4 " +
    "float8 for force foreign from fulltext grant group having high_priority hour_microsecond " +
    "hour_minute hour_second if ignore in index infile inner inout insensitive insert int int1 " +
    "int2 int3 int4 int8 integer intersect interval into is iterate join key keys kill leading " +
    "leave left like limit linear lines load localtime localtimestamp lock long longblob " +
    "longtext loop low_priority master_ssl_verify_server_cert match maxvalue mediumblob " +
    "mediumint mediumtext middleint minute_microsecond minute_second mod modifies natural " +
    "no_write_to_binlog not null numeric on optimize optionally or order out outer outfile over " +
    "partition precision primary procedure purge range read read_write reads real recursive " +
    "references regexp release rename repeat replace require resignal restrict return revoke " +
    "right rlike row_number rows schemas second_microsecond select sensitive separator set show " +
    "signal smallint spatial specific sql sql_big_result sql_calc_found_rows sql_small_result " +
    "sqlexception sqlstate sqlwarning ssl starting straight_join system table terminated then " +
    "tinyblob tinyint tinytext to trailing trigger true undo union unique unlock unsigned " +
    "update usage use using utc_date utc_time utc_timestamp values varbinary varchar " +
    "varcharacter varying when where while with write xor year_month zerofill"
  ).split(" "),
);

/** Words only MySQL reserves. */
export const mysqlReservedWords: ReadonlySet<string> = new Set(
  (
    "cube cume_dist database dense_rank empty first_value function generated get grouping " +
    "groups io_after_gtids io_before_gtids json_table lag last_value lateral lead manual " +
    "master_bind nth_value ntile of optimizer_costs option parallel percent_rank qualify rank " +
    "row schema stored tablesample virtual window"
  ).split(" "),
);

/** Words only MariaDB reserves, outside its Oracle mode. */
export const mariadbReservedWords: ReadonlySet<string> = new Set(
  (
    "current_role delete_domain_id do_domain_ids ignore_domain_ids offset page_checksum " +
    "parse_vcol_expr ref_system_id returning stats_auto_recalc stats_persistent " +
    "stats_sample_pages vector"
  ).split(" "),
);

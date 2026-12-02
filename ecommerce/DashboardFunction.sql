-- ============================================
-- ADMIN DASHBOARD: get_sale_order_summary
-- Safe to run again (CREATE OR REPLACE).
--
-- Summarises order lines from member, sale_order, sale_order_item and product.
-- Every filter is optional: NULL or '' means "no filter". The rows can be grouped
-- and sorted, and all of this can be used together. All the logic is in here, so
-- the app only passes the values from the page through.
--
-- Revenue is quantity x the product's unit_price (sale_order_item has no price of its own).
-- Age is the member's age on the order date, so an old order keeps the age group it had.
-- ============================================

CREATE OR REPLACE FUNCTION public.get_sale_order_summary(
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_gender TEXT DEFAULT NULL,        -- M or F
    p_product_type TEXT DEFAULT NULL,  -- eg Sports Bottle
    p_age_group TEXT DEFAULT NULL,     -- 0-24, 25-34, 35-44 or 45+
    p_status TEXT DEFAULT NULL,        -- COMPLETED, PACKING or CANCELLED
    p_group_by TEXT DEFAULT 'none',    -- none, product, product_type, member, gender, age_group, status
    p_sort_by TEXT DEFAULT 'total_revenue' -- total_revenue, order_count, total_quantity,
                                           -- average_order_value, latest_order, label
)
RETURNS TABLE (
    group_label TEXT,
    order_count BIGINT,
    customer_count BIGINT,
    total_quantity NUMERIC,
    total_revenue NUMERIC,
    average_order_value NUMERIC,
    latest_order_date TIMESTAMP WITHOUT TIME ZONE
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_gender TEXT := NULLIF(TRIM(p_gender), '');
    v_product_type TEXT := NULLIF(TRIM(p_product_type), '');
    v_age_group TEXT := NULLIF(TRIM(p_age_group), '');
    v_status TEXT := NULLIF(TRIM(p_status), '');
    v_group_by TEXT := COALESCE(NULLIF(TRIM(p_group_by), ''), 'none');
    v_sort_by TEXT := COALESCE(NULLIF(TRIM(p_sort_by), ''), 'total_revenue');
BEGIN
    -- ---------- Check the options ----------
    IF p_start_date IS NOT NULL AND p_end_date IS NOT NULL AND p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Start date cannot be after end date.';
    END IF;

    IF v_gender IS NOT NULL AND v_gender NOT IN ('M', 'F') THEN
        RAISE EXCEPTION 'Gender must be M or F.';
    END IF;

    IF v_status IS NOT NULL AND v_status NOT IN ('COMPLETED', 'PACKING', 'CANCELLED') THEN
        RAISE EXCEPTION 'Order status must be COMPLETED, PACKING or CANCELLED.';
    END IF;

    IF v_age_group IS NOT NULL AND v_age_group NOT IN ('0-24', '25-34', '35-44', '45+') THEN
        RAISE EXCEPTION 'Age group must be 0-24, 25-34, 35-44 or 45+.';
    END IF;

    IF v_product_type IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.product p WHERE p.product_type = v_product_type) THEN
        RAISE EXCEPTION 'Unknown product type: %.', v_product_type;
    END IF;

    IF v_group_by NOT IN ('none', 'product', 'product_type', 'member', 'gender', 'age_group', 'status') THEN
        RAISE EXCEPTION 'Group by must be none, product, product_type, member, gender, age_group or status.';
    END IF;

    IF v_sort_by NOT IN ('total_revenue', 'order_count', 'total_quantity', 'average_order_value', 'latest_order', 'label') THEN
        RAISE EXCEPTION 'Sort by must be total_revenue, order_count, total_quantity, average_order_value, latest_order or label.';
    END IF;

    -- ---------- Summarise ----------
    RETURN QUERY
    WITH lines AS (
        -- One row per order line, joined across the 4 tables, with the filters applied
        SELECT so.id AS order_id,
               so.order_datetime,
               so.status::TEXT AS status,
               m.id AS member_id,
               m.username::TEXT AS username,
               m.gender::TEXT AS gender,
               CASE
                   WHEN EXTRACT(YEAR FROM AGE(so.order_datetime, m.dob)) < 25 THEN '0-24'
                   WHEN EXTRACT(YEAR FROM AGE(so.order_datetime, m.dob)) < 35 THEN '25-34'
                   WHEN EXTRACT(YEAR FROM AGE(so.order_datetime, m.dob)) < 45 THEN '35-44'
                   ELSE '45+'
               END AS age_group,
               p.name::TEXT AS product_name,
               p.product_type::TEXT AS product_type,
               soi.quantity,
               soi.quantity * p.unit_price AS amount
        FROM public.sale_order so
        JOIN public.member m ON m.id = so.member_id
        JOIN public.sale_order_item soi ON soi.sale_order_id = so.id
        JOIN public.product p ON p.id = soi.product_id
        WHERE (p_start_date IS NULL OR so.order_datetime >= p_start_date)
          AND (p_end_date IS NULL OR so.order_datetime < p_end_date + 1)   -- the whole end day
          AND (v_gender IS NULL OR m.gender = v_gender)
          AND (v_product_type IS NULL OR p.product_type = v_product_type)
          AND (v_status IS NULL OR so.status = v_status)
    ),
    filtered AS (
        -- The age group is worked out above, so it is filtered here
        SELECT * FROM lines l WHERE v_age_group IS NULL OR l.age_group = v_age_group
    ),
    grouped AS (
        SELECT CASE v_group_by
                   WHEN 'product' THEN f.product_name
                   WHEN 'product_type' THEN f.product_type
                   WHEN 'member' THEN f.username
                   WHEN 'gender' THEN CASE f.gender WHEN 'M' THEN 'Male' WHEN 'F' THEN 'Female' ELSE f.gender END
                   WHEN 'age_group' THEN f.age_group
                   WHEN 'status' THEN f.status
                   ELSE 'All orders'
               END AS label,
               COUNT(DISTINCT f.order_id) AS orders,
               COUNT(DISTINCT f.member_id) AS customers,
               SUM(f.quantity) AS quantity,
               SUM(f.amount) AS revenue,
               ROUND(SUM(f.amount) / COUNT(DISTINCT f.order_id), 2) AS avg_order,
               MAX(f.order_datetime) AS latest
        FROM filtered f
        GROUP BY 1
    )
    SELECT g.label, g.orders, g.customers, g.quantity, g.revenue, g.avg_order, g.latest
    FROM grouped g
    -- Only one of these CASEs gives a value for the chosen option, the others are NULL
    ORDER BY
        CASE WHEN v_sort_by = 'total_revenue' THEN g.revenue END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'order_count' THEN g.orders END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'total_quantity' THEN g.quantity END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'average_order_value' THEN g.avg_order END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'latest_order' THEN g.latest END DESC NULLS LAST,
        g.label ASC;   -- also breaks ties for the other options
END;
$$;

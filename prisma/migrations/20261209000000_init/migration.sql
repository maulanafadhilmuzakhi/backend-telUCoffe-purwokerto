CREATE TABLE menus (
    menu_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku           VARCHAR(40) UNIQUE,
    name          VARCHAR(120) NOT NULL,
    description   TEXT,
    price         NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ingredients (
    ingredient_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          VARCHAR(120) NOT NULL UNIQUE,
    base_unit     VARCHAR(10) NOT NULL CHECK (base_unit IN ('g', 'ml', 'pcs')),
    current_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    min_stock     NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE recipe_items (
    menu_id             BIGINT NOT NULL REFERENCES menus(menu_id),
    ingredient_id       BIGINT NOT NULL REFERENCES ingredients(ingredient_id),
    quantity_per_serving NUMERIC(14,3) NOT NULL CHECK (quantity_per_serving > 0),
    PRIMARY KEY (menu_id, ingredient_id)
);

CREATE TABLE sales (
    sale_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receipt_no    VARCHAR(40) NOT NULL UNIQUE,
    sold_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    status        VARCHAR(12) NOT NULL DEFAULT 'completed'
                  CHECK (status IN ('completed', 'voided')),
    total_amount  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    notes         TEXT
);

CREATE TABLE sale_items (
    sale_item_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id         BIGINT NOT NULL REFERENCES sales(sale_id),
    menu_id         BIGINT NOT NULL REFERENCES menus(menu_id),
    menu_name_snapshot VARCHAR(120) NOT NULL,
    quantity        INTEGER NOT NULL CHECK (quantity > 0),
    unit_price      NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
    line_total      NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE sale_item_ingredients (
    sale_item_id          BIGINT NOT NULL REFERENCES sale_items(sale_item_id),
    ingredient_id         BIGINT NOT NULL REFERENCES ingredients(ingredient_id),
    ingredient_name_snapshot VARCHAR(120) NOT NULL,
    unit_snapshot         VARCHAR(10) NOT NULL CHECK (unit_snapshot IN ('g', 'ml', 'pcs')),
    quantity_per_serving  NUMERIC(14,3) NOT NULL CHECK (quantity_per_serving > 0),
    quantity_consumed     NUMERIC(14,3) NOT NULL CHECK (quantity_consumed > 0),
    PRIMARY KEY (sale_item_id, ingredient_id),
    UNIQUE (sale_item_id, ingredient_id, quantity_consumed)
);

CREATE TABLE inventory_movements (
    movement_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ingredient_id     BIGINT NOT NULL REFERENCES ingredients(ingredient_id),
    movement_type     VARCHAR(12) NOT NULL
                      CHECK (movement_type IN ('sale', 'opening', 'restock', 'adjustment')),
    quantity_delta    NUMERIC(14,3) NOT NULL CHECK (quantity_delta <> 0),
    sale_item_id      BIGINT,
    sale_quantity_snapshot NUMERIC(14,3),
    note              TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
        (movement_type = 'sale' AND quantity_delta < 0
          AND sale_item_id IS NOT NULL AND sale_quantity_snapshot IS NOT NULL
          AND sale_quantity_snapshot = -quantity_delta)
        OR
        (movement_type IN ('opening', 'restock') AND quantity_delta > 0
          AND sale_item_id IS NULL AND sale_quantity_snapshot IS NULL)
        OR
        (movement_type = 'adjustment'
          AND sale_item_id IS NULL AND sale_quantity_snapshot IS NULL)
    ),
    FOREIGN KEY (sale_item_id, ingredient_id, sale_quantity_snapshot)
      REFERENCES sale_item_ingredients(sale_item_id, ingredient_id, quantity_consumed)
);

CREATE TABLE stock_forecasts (
    forecast_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ingredient_id         BIGINT NOT NULL REFERENCES ingredients(ingredient_id),
    forecast_for          DATE NOT NULL,
    predicted_consumption NUMERIC(14,3) NOT NULL CHECK (predicted_consumption >= 0),
    recommended_restock  NUMERIC(14,3) NOT NULL CHECK (recommended_restock >= 0),
    model_name            VARCHAR(80) NOT NULL,
    generated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (ingredient_id, forecast_for, model_name)
);

CREATE INDEX idx_sales_sold_at ON sales (sold_at);
CREATE INDEX idx_sale_items_menu_id ON sale_items (menu_id);
CREATE INDEX idx_movements_ingredient_created
    ON inventory_movements (ingredient_id, created_at DESC);
CREATE INDEX idx_forecasts_date ON stock_forecasts (forecast_for);

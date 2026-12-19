-- Owner (2026-12-19): the columns shown in the clients table come first ("dándole prioridad en
-- especial para que las columnas que se muestran en la vista de la tabla").
-- 50 each: Edad (birth date or age), Ingreso, and Aseguradoras/Ramos (both come from the policies, so
-- they count once). 50 is more than all the other fields together (43), so the order is: how many
-- table columns are filled, then the other fields by how often they are usually filled (4/3/2/1).
-- Dependientes is counted from the family (other rows) and shows 0 when there are none: not counted.
alter table public.contacts alter column completeness set expression as ((
  50 * (
      (birth_date is not null or age is not null)::int
    + (coalesce(btrim(income_range), '') <> '')::int
    + (cardinality(insurers) > 0)::int)
  + 4 * (
      (coalesce(btrim(first_names), '') <> '' or coalesce(btrim(business_name), '') <> '')::int
    + (coalesce(btrim(gender), '') <> '')::int
    + (coalesce(btrim(street), '') <> '' or coalesce(btrim(postal_code), '') <> ''
       or coalesce(btrim(colony), '') <> '')::int
    + (coalesce(btrim(person_type), '') <> '')::int
    + (coalesce(btrim(rfc), '') <> '')::int)
  + 3 * (
      (coalesce(btrim(phone), '') <> '')::int
    + (coalesce(btrim(email), '') <> '')::int)
  + 2 * (coalesce(btrim(fiscal_name), '') <> '')::int
  + (coalesce(btrim(municipality), '') <> '')::int
  + (coalesce(btrim(state), '') <> '')::int
  + (coalesce(btrim(curp), '') <> '')::int
  + (coalesce(btrim(nationality), '') <> '')::int
  + (coalesce(btrim(birth_country), '') <> '')::int
  + (coalesce(btrim(phone_type), '') <> '')::int
  + (coalesce(btrim(business), '') <> '')::int
  + (coalesce(btrim(occupation), '') <> '')::int
  + (coalesce(btrim(marital_status), '') <> '')::int
  + (coalesce(btrim(medical_service), '') <> '')::int
  + (coalesce(btrim(retirement), '') <> '')::int
  + (coalesce(btrim(fiscal_regime), '') <> '')::int
  + (coalesce(btrim(notes), '') <> '')::int
  + (conditions is not null)::int
  + (pep is not null)::int
)::smallint);

-- LOCAL ONLY. Fully invented data (names, numbers, plates). Never derived from real files.
-- Idempotent: clears this agent's rows, then inserts again. :agent is the test agent id.
delete from public.policies where agent_id = :'agent';
delete from public.contacts where agent_id = :'agent';
delete from public.vehicles where agent_id = :'agent';

insert into public.contacts (id, agent_id, name, first_names, last_name_1, last_name_2, client_type, phone, email, insurers, lines) values
  ('00000000-0000-4000-8000-0000000000a1', :'agent', 'Persona Prueba Alfa Uno', 'Persona Prueba', 'Alfa', 'Uno', 'cliente', '5500000001', 'alfa@example.test', '{GNP}', '{autos}'),
  ('00000000-0000-4000-8000-0000000000a2', :'agent', 'Persona Prueba Beta Dos', 'Persona Prueba', 'Beta', 'Dos', 'cliente', '5500000002', 'beta@example.test', '{Quálitas}', '{autos}'),
  ('00000000-0000-4000-8000-0000000000a3', :'agent', 'Persona Prueba Gamma Tres', 'Persona Prueba', 'Gamma', 'Tres', 'cliente', '5500000003', 'gamma@example.test', '{Quálitas}', '{autos}');

insert into public.policies (id, agent_id, insurer, policy_number, start_on, end_on, line, payment_status, total_premium) values
  ('00000000-0000-4000-8000-0000000000b1', :'agent', 'GNP', '9900000001', current_date - 300, current_date + 65, 'autos', 'Pagada', 10000),
  ('00000000-0000-4000-8000-0000000000b2', :'agent', 'Quálitas', '9900000002', current_date - 200, current_date + 165, 'autos', 'Pagada', 8000),
  ('00000000-0000-4000-8000-0000000000b3', :'agent', 'Quálitas', '9900000003', current_date - 350, current_date + 15, 'autos', 'Pendiente', 9000);

insert into public.policy_people (agent_id, policy_id, contact_id, role) values
  (:'agent', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 'contratante'),
  (:'agent', '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a2', 'contratante'),
  (:'agent', '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a3', 'contratante');

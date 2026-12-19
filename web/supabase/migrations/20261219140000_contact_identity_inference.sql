-- Owner (2026-12-19): what can be assumed is saved without asking the agent; César reviews before
-- official documents. One place for every way a person arrives (Excel, policy upload, new client, bot):
--   1. contacts_full_name  splits a full name into nombre(s) / paterno / materno when it is clear.
--   2. contacts_identity   fills empty fields from a trusted CURP or RFC, and the gender from the name.
-- Nothing that is already saved is overwritten. Every change is logged by contacts_audit.

-- Clear given names from the CDMX Registro Civil (2000-2023, at least 100 records and 95% one sex).
-- Mirrors the "femenino" / "masculino" groups of web/src/lib/crm/gender/cdmx.json plus its corrections.
create table public.given_names (
  name text primary key check (name = upper(name)),
  gender text not null check (gender in ('femenino', 'masculino'))
);
alter table public.given_names enable row level security;
create policy given_names_read on public.given_names for select to anon, authenticated using (true);

insert into public.given_names (name, gender)
select name, 'femenino' from regexp_split_to_table('ABBY ABIGAIL ABRIL ABYADE ADA ADAMARI ADAMARIS ADAMARY ADARA ADELA ADELE ADELINE ADHARA ADILENE ADRIANA AFRICA AGALI AGLAE AGNES AHTZIRI AIDA AIDE AIDEE AIKO AILANI AILANY AILED AILEEN AILEN AILIN AILINE AILYN AIME AIMEE AINA AINARA AINHOA AISHA AISLIN AISLINN AISLYN AITANA AITHANA AIXA AKANE AKARI AKEMI AKETZALI AKETZALLI ALAIA ALANA ALANI ALANIS ALANNA ALBA ALEIDA ALEJANDRA ALEJANDRINA ALELI ALELY ALESSA ALESSANDRA ALESSIA ALEXA ALEXANDRA ALEXIA ALEXSANDRA ALEYDA ALEYDIS ALHELI ALIA ALICE ALICIA ALIKA ALIN ALINA ALINE ALINNE ALISON ALISSA ALISSON ALITZEL ALIX ALIZ ALIZE ALIZEE ALIZON ALIZZE ALLEGRA ALLISON ALLISSON ALLIZON ALLYSON ALMA ALMUDENA ALONDRA ALYN ALYNE ALYSON ALYSSA ALYSSON AMADA AMAIA AMAIRANI AMAIRANY AMAITE AMALIA AMALINALLI AMANDA AMARA AMARIS AMAYA AMAYRANI AMAYRANY AMBAR AMBER AMELI AMELIA AMELIE AMELLALI AMELLALY AMELY AMERICA AMEYALI AMEYALLI AMI AMIRA AMPARO AMY ANA ANABEL ANAHI ANAHY ANAI ANAID ANAIS ANALI ANALIA ANALY ANAY ANAYANSI ANAYATZIN ANAYELI ANDREA ANEL ANELISSE ANELIZ ANELY ANETH ANETT ANETTE ANGELA ANGELES ANGELICA ANGELINA ANGELINE ANGELIQUE ANGELY ANGIE ANGY ANIA ANN ANNA ANNE ANNEL ANNET ANNETTE ANNIA ANNIE ANNY ANTONELLA ANTONIA ANTONIETA ANYA ANYELI ANYELIN AOLANI APRIL AQUETZALI AQUETZALLI ARACELI ARACELY ARANTXA ARANTZA ARANXA ARANZA ARANZAZU ARELI ARELY AREMI AREMY ARGELIA ARIA ARIADNA ARIADNE ARIANA ARIANNA ARIANNE ARIATNA ARIDAI ARIDAY ARIELA ARISBETH ARIZBETH ARLEN ARLENE ARLET ARLETE ARLETH ARLETT ARLETTE ARTEMISA ARUMI ARUMY ARWEN ARYA ASERET ASHANTI ASHANTY ASHLEE ASHLEY ASHLI ASHLIN ASHLY ASHLYE ASHLYN ASTRID ATALIA ATENEA ATHENA ATHENEA ATHZIRI ATHZIRY ATZIRI ATZIRY AUDREY AURA AUREA AURORA AVIGAIL AVRIL AYANAMI AYARI AYDE AYDEE AYELEN AYLA AYLEEN AYLEN AYLIN AYLINE AYME AYSEL AYTANA AYUMI AZENETH AZUCENA AZUL BARBARA BEATRIZ BEGO BELEM BELEN BELINDA BELLA BERENICE BERTHA BETSABE BETSAIDA BETSY BETZABE BETZABET BETZABETH BETZAIDA BETZY BIANCA BIBIANA BLANCA BRENDA BRIANA BRIANDA BRIANNA BRIDGET BRIGITTE BRISA BRISEIDA BRISEYDA BRISIA BRISSA BRISSIA BRITANI BRITANNY BRITANY BRITHANY BRITNEY BRITTANY BRIZA BRYANA BRYANNA CAELI CAMILA CAMILLA CANDY CAREN CARIDAD CARINA CARLA CARLOTA CARMEN CARMINA CAROL CAROLA CAROLINA CAROLINE CASANDRA CASSANDRA CATALEYA CATALINA CATHERIN CATHERINE CECILIA CELESTE CELIA CELIC CELINA CELINE CESIA CHANTAL CHARLOTTE CHELSEA CHIARA CHLOE CHRISTINA CHRISTINE CIARA CIELO CINDY CINTHIA CINTHYA CINTIA CINTYA CIRCE CITLALI CITLALLI CITLALLY CITLALY CLAIRE CLARA CLARISSA CLAUDIA CLOE COLETTE CONCEPCION CONSTANZA CONSUELO CORAL CORALINE CORINA COSETTE CRISTAL CRISTEL CRISTINA CRYSTAL CYNTHIA DAANA DAELYN DAENERYS DAFNE DAIANA DAILA DAILYN DAIRA DAISY DALAY DALEYZA DALIA DALILA DAMARA DAMARIS DANA DANAE DANAEE DANAHE DANAHI DANAI DANAY DANELY DANIA DANIELA DANIELLA DANIELLE DANITZA DANNA DANNAE DANNIA DANYA DAPHNE DARA DARIA DARIANA DARIELA DARINA DARINKA DARLA DARLENE DASHA DAYAMI DAYANA DAYANARA DAYANE DAYANI DAYANNA DAYANNE DAYLIN DAYNA DAYRA DEBANHI DEBORA DEBORAH DEISY DEL DELIA DENI DENICE DENISE DENISS DENISSE DENNISE DENNISSE DESIRE DESIREE DESSIRE DESTINY DEVANY DEYANIRA DHAMAR DIANA DIANE DIANEY DIANNE DINORAH DIRA DOLORES DOMINIKA DONAJI DORA DORIS DULCE EDITH EDNA EILEEN EIMI EIMY EIZA ELAINE ELDA ELENA ELEONOR ELIA ELIANA ELIANE ELIDETH ELIETTE ELIF ELISA ELISABET ELISABETH ELISE ELISSA ELIZA ELIZABET ELIZABETH ELLA ELOISA ELSA ELSY ELVIA ELVIRA EMA EMELI EMELY EMELYN EMI EMILI EMILIA EMILIANA EMILIE EMILY EMIRETH EMMA EMMILY ENID ENYA ERANDY ERENDIRA ERICA ERICKA ERIKA ESBEIDY ESCARLET ESMERALDA ESPERANZA ESTEFANI ESTEFANIA ESTEFANNY ESTEFANY ESTEFANYA ESTELA ESTEPHANI ESTEPHANIA ESTEPHANIE ESTEPHANY ESTER ESTHEFANY ESTHER ESTIBALIZ ESTRELLA ETHEL EUGENIA EUNICE EURIDICE EVA EVANGELINA EVANGELINE EVELIN EVELYN EVOLET EVOLETH EYMI FABIANA FABIOLA FANNY FANY FARAH FATIMA FEDRA FERNANDA FLOR FLORENCIA FRANCESCA FRANCIA FRANCISCA FRIDA FRYDA GABRIELA GABRIELLA GAIA GALA GALIA GALILEA GEMA GEMMA GENESIS GEORGETTE GEORGINA GEOVANA GEOVANNA GERALDI GERALDIN GERALDINE GERALDINNE GERALDY GERALDYNE GETSEMANI GETZEMANI GETZEMANY GIA GIANNA GIMENA GINA GIOVANA GIOVANNA GISEL GISELA GISELE GISELL GISELLE GISSEL GISSELL GISSELLE GIULIANA GLADYS GLORIA GRACE GRACIELA GRECIA GRETA GRETEL GRETTEL GRETTELL GRISEL GRISELDA GRISELL GRISSEL GUILLERMINA HADASA HADASSA HAIDE HAIDEE HAILEY HANA HANIA HANNA HANNAH HANNIA HANNY HANNYA HARUMI HARUMY HATZIRI HATZIRY HAYDE HAYDEE HEFZIBA HEIDI HEIDY HELEN HELENA HELLEN HERMIONE HILARY HILDA HILLARY HIROMI IBETH IDALI IDALY ILANA ILCE ILEANA ILIANA ILSE IMELDA INDA INES INGRID INNA IRAIS IRAZU IRENE IRERI IRIDIAN IRINA IRIS IRLANDA IRMA ISABEL ISABELA ISABELLA ISABELLE ISAMAR ISAURA ISELA ISIS ISMERAI ITALIA ITANDEHUI ITARI ITATI ITAYETZI ITZAMARA ITZAYANA ITZEL ITZIA ITZURI ITZURY IVANA IVANKA IVANNA IVET IVETH IVETT IVETTE IVON IVONE IVONNE IVY IXCHEL IXEL IZABELLA JACKELINE JACQUELIN JACQUELINE JACQUELYN JADE JAMILET JAMILETH JANA JANE JANELLE JANELY JANET JANETH JANETT JANETTE JANI JANIA JANICE JANINE JANIS JANNA JANNET JANNETH JAQUELIN JAQUELINE JAQUELINNE JAQUELYN JARETZI JARETZY JARUMI JASIBE JASIVE JASMIN JASMINE JATZIBE JATZIRI JATZIRY JAZLYN JAZMIN JAZMINE JEANETTE JEANNETTE JEHIELI JENIFER JENIFFER JENNIFER JENNY JENNYFER JENYFER JERALDINE JESABEL JESICA JESSENIA JESSICA JEZABEL JHOANA JHOANNA JHOVANA JIMENA JOALY JOANA JOANNA JOAQUINA JOCABED JOCABETH JOCELIN JOCELINE JOCELYN JOCELYNE JOELY JOHANA JOHANNA JOKEBED JOLETTE JOLIE JORDANA JOSABET JOSABETH JOSEFINA JOSELIN JOSELINE JOSELYN JOSELYNE JOSEPHINE JOSSELIN JOSSELINE JOSSELYN JOVANA JOVANNA JOYCE JUANA JUANITA JUDIT JUDITH JULIA JULIANA JULIANNA JULIE JULIET JULIETA JULIETH JULIETT JULIETTE JULISA JULISSA KAELI KAELY KAILANI KAILANY KAITLYN KALI KAMILA KAMILAH KAORI KAORY KARELY KAREN KARIME KARINA KARLA KAROLINA KARYME KASANDRA KASSANDRA KATE KATERIN KATERINE KATERYN KATHERIN KATHERINE KATHERYN KATHERYNE KATHIA KATHYA KATIA KATIE KATY KATYA KAYLA KAYLANI KAYLEE KEIDY KEILA KEILANI KEILANY KEILY KEIRA KEIRY KELLY KENDRA KENIA KENNIA KENNYA KENYA KEREN KETZALLI KETZALY KEYLA KEYLANI KEYLI KEYLIN KEYRA KIANA KIARA KIMBERLEY KIMBERLI KIMBERLY KINNERETH KIRA KITZIA KRISTAL KRISTEL KRISTELL KRISTEN KRYSTAL KYARA KYLIE KYTZIA LAIA LAILA LAISHA LAKSHMI LARA LARISA LARISSA LAURA LAYLA LEA LEAH LEIA LEIDY LEILA LEILANI LEILANY LEIRE LENA LEONOR LEONORA LESLEY LESLI LESLIE LESLY LESLYE LESSLIE LESSLY LETICIA LEYDI LEYLA LEYLANI LEYLANY LEZLY LIA LIAH LIBERTAD LIDIA LILA LILI LILIA LILIAN LILIANA LILIBETH LILITH LILLIAN LILY LINA LINDA LINDSAY LINDSEY LINET LINETH LINETTE LISA LISBET LISBETH LISET LISETH LISETTE LISSET LISSETE LISSETH LISSETTE LITZI LITZY LIZ LIZBET LIZBETH LIZET LIZETH LIZETT LIZETTE LIZZET LIZZETH LLUVIA LOLA LORELEI LORELEY LORENA LORENZA LORETTA LOS LOURDES LUA LUANA LUCERO LUCIA LUCIANA LUCILA LUCY LUISA LUNA LUPITA LUZ LYA LYDIA LYNETTE LYNN MABEL MACARENA MADAI MADAY MADELEINE MADELIN MADELINE MADELYN MADISON MADISSON MAGALI MAGALY MAGDA MAGDALENA MAGNOLIA MAHELET MAIA MAILEN MAILYN MAIRA MAIRIM MAIRYN MAITE MALENY MALILLANY MALINALI MALINALLI MANELYK MANUELA MAR MARA MARBELLA MARCELA MARCIA MARELI MARELY MARGARET MARGARITA MARGOT MARI MARIA MARIAJOSE MARIAM MARIAN MARIANA MARIANNA MARIANNE MARIBEL MARICARMEN MARICELA MARICRUZ MARIE MARIEL MARIELA MARIELLE MARIELY MARIFER MARIJOSE MARILU MARILYN MARINA MARISA MARISELA MARISOL MARISSA MARITZA MARJORIE MARLA MARLEN MARLENE MARLENNE MARLENY MARTHA MARTINA MARY MARYAM MARYCARMEN MARYFER MATILDA MATILDE MAURA MAUREEN MAXINE MAYA MAYDELIN MAYELA MAYLEN MAYLIN MAYRA MAYRANI MAYRIM MAYRIN MAYTE MAYTHE MAYUMI MEGAN MEGHAN MEI MELANI MELANIE MELANNIE MELANNY MELANY MELANYE MELINA MELINDA MELISA MELISSA MELIZA MELODY MERARI MERARY MERCEDES MEREDITH MERIDA MERITXELL METZI METZLI METZTLI MEZTLI MIA MICAELA MICHELLE MIDORI MIKAELA MILA MILAGROS MILCA MILDRED MILDRET MILDRETH MILENA MILENKA MILEY MILKA MILLA MINA MINERVA MIRANDA MIRARI MIREILLE MIREL MIRELLE MIREYA MIRIAM MIRIAN MIRNA MIROSLAVA MIRYAM MISHEL MISHELL MISHELLE MITZI MITZY MONCERRAT MONICA MONIQUE MONSERRAT MONSERRATH MONTSERRAT MONTSERRATH MONZERRAT MYA MYRIAM NADIA NADINE NAHID NAHIMA NAHOMI NAHOMY NAIARA NAIDELIN NAIDELYN NAILA NAILEA NAIMA NAIROBI NALLELI NALLELY NANCI NANCY NAOMI NAOMY NASHLA NASHLY NATALI NATALIA NATALIE NATALY NATALYA NATASHA NATHALI NATHALIA NATHALIE NATHALY NATSUMI NAYDELIN NAYELI NAYELLI NAYELY NAYLA NAYLEA NAZLI NAZLY NELLI NELLY NELY NEREA NEREIDA NICOL NICOLE NICOLLE NICTE NICTEHA NIDIA NIKOL NIKOLE NIKTE NINA NIRVANA NITZIA NIZA NOELANI NOELIA NOEMI NOEMY NOHEMI NORA NORMA NUBIA NURIA NURY ODALIS ODALYS ODET ODETH ODETT ODETTE OFELIA OLGA OLIVIA ORIANA OSMARA PADME PALOMA PAMELA PAOLA PATRICIA PAULA PAULET PAULETT PAULETTE PAULINA PENELOPE PERLA PIA PILAR POLET POLETH POLETT POLETTE PRISCILA PRISCILLA QUETZALI QUETZALLI QUETZALLY QUETZALY RACHEL RAFAELA RAFAELLA RAQUEL RASHEL REBECA REBECCA REBEKA REGINA REINA RENATA RENATHA RENATTA RENEE REYNA RIHANNA RITA ROBERTA ROCIO ROMINA ROSA ROSALBA ROSALIA ROSALINDA ROSARIO ROSAURA ROSE ROSELYN ROXANA RUBI RUBY RUT RUTH SABINA SABINE SABRINA SADAI SAHARA SAHIAN SAHILY SAHORI SAHORY SAIRA SAKURA SALMA SAMADHI SAMAI SAMANTA SAMANTHA SAMARA SAMAY SAMIRA SANDRA SANDY SANTA SAORI SAORY SARA SARAH SARAHI SARAHY SARAI SARAY SAYRA SAYUMI SAYURI SCARLET SCARLETH SCARLETT SCARLETTE SELENA SELENE SELINA SHADANI SHADANY SHAKTI SHAKTY SHANI SHANIA SHANTAL SHARAI SHARENI SHARENY SHARI SHARIS SHARON SHAYLA SHECCID SHEILA SHERLIN SHERLYN SHEYLA SHIREL SHIRLEY SIBEL SIGRID SILVANA SILVIA SIMONE SIOMARA SOCORRO SOF SOFIA SOL SOLANGE SOLEDAD SONIA SOPHIA SOPHIE SOPHYA STACEY STACY STEFANI STEFANIA STEFANIE STEFANY STELLA STEPHANI STEPHANIA STEPHANIE STEPHANY STHEFANY SUEMY SUGEY SUHEY SUJEY SUNDURY SURI SURY SUSAN SUSANA SUZETTE TABATA TABATHA TAIS TAISHA TAMAR TAMARA TANIA TANYA TATIANA TERESA TERESITA TESSA THAILY THAIS THALIA THAMARA THANIA THAYLI THELMA TIANA TIARE TIARET TIFFANY TONANTZIN TONATZIN TRIANA URSULA VAITIARE VALENTINA VALERI VALERIA VALERIE VALERY VALESKA VALLOLET VANESA VANESSA VANIA VANNESA VANNIA VANNYA VANYA VAYOLET VENUS VERA VERENICE VERONICA VIANEY VIANNEY VICTORIA VIOLET VIOLETA VIOLETTA VIRGINIA VIRIDIANA VIVIAN VIVIANA WENDI WENDOLIN WENDOLINE WENDOLYN WENDOLYNE WENDY XADANI XALLY XANA XANAT XANATH XARENI XARENY XCARET XENIA XIADANI XIADANY XIMENA XIOMARA XITLALI XITLALY XOCHIQUETZAL XOCHITL YADHIRA YADIRA YAELI YAHAIRA YAILIN YAIZA YAJAIRA YAMELI YAMILA YAMILE YAMILED YAMILET YAMILETH YAMILETT YAMILETTE YAMILI YAMILLE YANELI YANELY YANET YANETH YANILEN YANIN YAQUELIN YAQUELINE YARA YARAZET YARELI YARELY YAREMI YARENI YARETZI YARETZY YARITZA YARITZI YARUMI YASMIN YATANA YATZIL YATZIN YATZIRI YATZIRY YAZMIN YEIMI YELENA YELITZA YEMAYA YENIFER YENNIFER YERALDI YERALDIN YERALDINE YERETZI YESENIA YESICA YESSENIA YESSICA YETZALI YEXALEN YEYETZI YHOALIBETH YISEL YISSEL YOALI YOALY YOANA YOCELIN YOCELYN YOHALI YOHANA YOLANDA YOLOTZIN YORLEY YOSELIN YOSELINE YOSELYN YOSSELIN YOVANA YUDITH YUKARI YULEIMI YULENI YULI YULIANA YULIANNA YULIET YULIETH YULISA YULISSA YUNUET YUNUETH YURIDIA YURIKO YURITZI YURITZY YUTZIL YVETTE YVONNE ZACNITE ZAFIRO ZAHIRA ZAHORI ZAHORY ZAIDA ZAIDE ZAIRA ZAMARA ZAMIRA ZARA ZARAH ZARAHI ZARAI ZAYRA ZAYURI ZAZIL ZELTZIN ZIANYA ZO ZOE ZOEY ZULEIMA ZULEMA ZULEY ZULEYMA ZULLY ZURI ZURIA ZURISADAI ZYANYA', ' ') name
union all
select name, 'masculino' from regexp_split_to_table('AARON ABDEL ABDIAS ABDIEL ABDUL ABEL ABELARDO ABIMAEL ABNER ABRAHAM ABRAHAN ABRAM ACXEL ADAEL ADAHIR ADAIR ADALBERTO ADAM ADAN ADIEL ADOLFO ADONIS ADRIAN ADRIANO ADRIEL ADRIK AGUSTIN AHMED AIDAN AIDEN AILTON AKI AKY ALAIN ALAM ALAN ALBERT ALBERTO ALDAHIR ALDAIR ALDEBARAN ALDHAIR ALDO ALEC ALECK ALEJANDRO ALEK ALEPH ALESSANDRO ALEX ALEXANDER ALEXANDRE ALEXANDRO ALEXEI ALEXIS ALEXSANDER ALFONSO ALFREDO ALLAN ALLEN ALONSO ALONZO ALVARO AMADEO AMADEUS AMADO AMADOR AMAURI AMAURY AMILCAR AMIN AMIR ANDER ANDERSON ANDONI ANDR ANDRE ANDREAS ANDREE ANDREI ANDRES ANDREU ANDREW ANDREY ANDRICK ANDRIK ANDROS ANGEL ANGELLO ANGELO ANIBAL ANSELMO ANTHONY ANTHUAN ANTOINE ANTON ANTONI ANTONIO ANTONY ANTUAN ANTWAN ANUAR ANWAR APOLO AQUILES ARAM ARATH ARES ARGENIS ARICK ARMANDO ARNOLD ARNULFO ARON ARTEMIO ARTHUR ARTURO AS ASAEL ASAF ASHER ASIEL ASLAN AUGUSTO AURELIO AUSTIN AXAYACATL AXCEL AXEL AXELL AXL AYAX AYLAN AYRTON AZAEL AZAHEL AZIEL BAIRON BALAM BALTAZAR BARUC BARUCH BARUK BARUSH BASTIAN BAYRON BENITO BENJAMIN BENNY BERNABE BERNARDO BLADIMIR BOSCO BRADLEY BRAIAN BRANDO BRANDOM BRANDON BRAULIO BRAYAM BRAYAN BRIAN BRUCE BRUNO BRYAN BRYANT BYRON CAIN CALEB CAMILO CANEK CARIM CARLO CARLOS CEDRIC CEDRICK CEDRIK CESAR CHARLES CHARLY CHRISTIAN CHRISTOFER CHRISTOPER CHRISTOPHER CLAUDIO CLEMENTE CONSTANTINO CRISTHIAN CRISTHOFER CRISTHOPER CRISTIAN CRISTO CRISTOBAL CRISTOFER CRISTOFHER CRISTOPHER CUAUHTEMOC DAEL DAIRON DAMIAN DAN DANIEL DANILO DANTE DANYAEL DAREK DAREL DARELL DAREN DARIEL DARIO DARWIN DAVID DAYRON DELFINO DEMETRIO DEMIAN DENILSON DENZEL DERECK DEREK DERIAN DERICK DIDIER DIEGO DILAN DILLAN DIMITRI DIOS DOMINGO DOMINIC DOMINICK DONATO DONNOVAN DONOBAN DONOVAN DORIAN DUSTIN DYLAN EBER EDAHI EDDER EDDIE EDDY EDEL EDER EDGAR EDGARDO EDHER EDISON EDMUNDO EDOARDO EDRIC EDRICK EDSON EDU EDUARD EDUARDO EDWARD EDWIN EDWING EDWYN EFRAIN EFREN EHECATL EIDAN EIDEN EINAR EITAN EITHAN ELEAZAR ELIAB ELIAM ELIAN ELIAS ELIEL ELIER ELIEZER ELIHU ELIJAH ELIOT ELIOTH ELISEO ELIU ELIUD ELIUT ELLIOT ELMER ELOY ELVIS EMANUEL EMERSON EMIL EMILIANO EMILIO EMIR EMMANUEL ENOC ENRIQUE ENZO ERASMO ERIC ERICK ERIK ERNESTO EROS ERWIN ESAU ESDRAS ESTEBAN ETHAN ETIENNE EUGENIO EUSEBIO EVAN EVANDER EVARISTO EVER EVERARDO EYDAN EYTHAN EZEQUIEL EZRA FABIAN FABIO FABRICIO FABRIZIO FABRIZZIO FARID FAUSTINO FAUSTO FAVIO FEDERICO FELIPE FELIX FERMIN FERNANDO FERRAN FIDEL FLAVIO FRANCISCO FRANCO FRANK FREDDY FREDY FROYLAN GABINO GABRIEL GADIEL GAEL GAMALIEL GARETH GARY GASTON GENARO GEORGE GEOVANI GEOVANNI GEOVANNY GEOVANY GERARD GERARDO GERMAN GERONIMO GERSON GIAN GIANCARLO GIANLUCA GIBRAN GIL GILBERTO GIOVANI GIOVANNI GIOVANNY GIOVANY GONZALO GREGORIO GREGORY GUILLERMO GUSTAVO HABIB HABID HAKIM HANS HANSEL HANZEL HAROLD HASSAN HAZAEL HAZIEL HEBER HECTOR HENRY HERIBERTO HERNAN HILARIO HIRAM HIROSHI HORACIO HORUS HUGO HUMBERTO IAAN IAM IAN IANN IBRAHIM ICKER IGNACIO IGO IHAN IKAL IKER IKTAN ILAN IMANOL IRVIN IRVING IRWIN ISAAC ISAC ISACC ISAEL ISAI ISAIAH ISAIAS ISAID ISAY ISIDRO ISMAEL ISRAEL ISRRAEL ISSAC ITHAN ITZCOATL IVAN IZAN JACIEL JACINTO JACK JACOB JACOBO JADEN JADIEL JAFET JAFETH JAHAZIEL JAHIR JAIM JAIME JAIR JAIRO JAKE JAMES JAN JAPHET JARED JASIEL JASON JAVIER JAZIEL JEAN JEFFERSON JEFFREY JEFTE JEHU JEREMIAS JEREMY JEROME JERONIMO JERRY JERSON JES JESE JESHUA JESUS JEZRAEL JHAIR JHOAN JHON JHONATAN JHOVANY JIBRAN JIMMY JIRAM JOAB JOAHAN JOAO JOAQUIN JOB JOCSAN JOE JOEL JOFIEL JOHAN JOHANN JOHN JOHNATHAN JOHNNY JONAS JONATAN JONATHAN JORDAN JORDI JORDY JOREL JORGE JOSAFAT JOSAFATH JOSEF JOSEMARIA JOSEP JOSEPH JOSHEP JOSHUA JOSHUE JOSIAS JOSIMAR JOSMAN JOSMAR JOSSUE JOSTIN JOSUA JOSUE JOVAN JOVANI JOVANNI JOVANNY JOVANY JR JUAN JULEN JULIAN JULIO JUNIOR JUSTIN KAEL KAIN KALEB KALED KALEF KALEL KALET KALETH KARLO KELVIN KENAI KENDRICK KENJI KENNETH KERIM KEVIN KEVYN KHALED KHALIL KILIAN KIYOSHI KRISTOFF KRISTOPHER KYLIAN LANDER LANDON LARRY LAURO LAZARO LEANDRO LENIN LENNIN LEO LEOBARDO LEON LEONARDO LEONEL LEONIDAS LEOPOLDO LEVI LIAM LINO LIONEL LISANDRO LIZANDRO LOGAN LORENZO LOUIS LUCA LUCAS LUCCA LUCIANO LUCIO LUDWIG LUIS LUKA LYAM MAEL MALIK MANUEL MARC MARCELINO MARCELO MARCIAL MARCO MARCOS MARCUS MARIANO MARIO MARK MARLON MARTIN MARVIN MASSIMO MAT MATEO MATHEO MATHEW MATHIAS MATIAS MATTEO MATTHEW MATTHIAS MATTIAS MAURICIO MAURO MAX MAXIMILIAN MAXIMILIANO MAXIMINO MAXIMO MELVIN MIGUEL MIJAEL MIKAEL MIKE MIKEL MILO MILTON MISAEL MISSAEL MIZAEL MOHAMED MOISES MOSHE MURAT NADIR NAHUM NATAN NATANAEL NATHAN NATHANAEL NATHANIEL NEITHAN NEIZAN NELSON NESTOR NEYMAR NEYTAN NEYTHAN NICHOLAS NICOLAS NIKOLAS NOAH NOE NOEL NORBERTO NORMAN OBED OCIEL OCTAVIO ODIN OLAF OLEG OLIVER OMAR ORLANDO OSBALDO OSCAR OSIEL OSKAR OSMAN OSMAR OSTIN OSVALDO OSWALDO OTONIEL OWEN OZIEL PABLO PAOLO PATRICIO PATRICK PAUL PAULINO PAULO PAVEL PEDRO PETER PIERRE POLO PORFIRIO QUETZALCOATL RAFAEL RAMIRO RAMON RAMSES RANDY RAPHAEL RASHID RAUL RAYMOND RAYMUNDO RENATO RENE REY REYES REYLI REYNALDO RICARDO RICHARD RIGOBERTO ROBERT ROBERTO RODOLFO RODRIGO ROGELIO ROGER ROLANDO ROMAN ROMARIO ROMEL ROMEO ROMMEL RONALDO ROQUE ROSENDO ROY RUBEN RYAN SABINO SAHID SAID SAJID SALATIEL SALOMON SALVADOR SAMAEL SAMIR SAMUEL SANDRO SANTIAGO SANTINO SANTOS SAUL SAULO SCOTT SEAN SEBASTIAN SERAFIN SERGIO SET SETH SILVERIO SILVESTRE SIMON SINUHE STEFAN STEFANO STEPHAN STEPHEN STEVE STEVEN TADEO TENOCH TEO TEODORO THEO THIAGO THOMAS TIAGO TLACAELEL TOMAS TONATHIU TONATIHU TONATIUH TONY TRISTAN TYRONE UBALDO ULICES ULISES ULYSSES URIEL USIEL UZIEL UZZIEL VADHIR VALENTE VALENTIN VALENTINO VICENTE VICTOR VIDAL VINCENT VLADIMIR WALTER WENCESLAO WILLIAM WILLIAMS XAVI XAVIER YADIEL YAFET YAGO YAHEL YAHIR YAIR YAMIR YANDEL YANNICK YAOTL YASIR YASSER YERICK YERIK YESHUA YIBRAN YOAV YOBANI YOEL YOHAN YOJAN YOLTIC YONATAN YONATHAN YORDI YOREL YOSAFAT YOSEF YOSGAR YOSGART YOSHUA YOSMAR YOSTIN YOVANI YUREM YUSEF YUSSEF ZABDIEL ZADKIEL ZADQUIEL ZAHID ZAHIR ZAID ZAIR ZAREK ZAYD ZEUS ZLATAN ZURIEL', ' ') name;
-- The source counts each part of "María José" on its own, which hides JOSE; MA is "Ma." for María.
insert into public.given_names (name, gender) values ('JOSE', 'masculino'), ('MA', 'femenino')
on conflict (name) do update set gender = excluded.gender;

-- Uppercase without vowel accents; Ñ stays.
create function public.name_key(word text) returns text
language sql immutable strict set search_path = '' as $$
  select translate(upper(word), 'áéíóúüàèìòùÁÉÍÓÚÜÀÈÌÒÙñ', 'AEIOUUAEIOUAEIOUUAEIOUÑ')
$$;

create function public.given_gender(word text) returns text
language sql stable strict set search_path = '' as $$
  select gender from public.given_names where name = public.name_key(word)
$$;

-- Words that join a compound surname: "de la Cruz", "Gomez del Villar", "San Pedro".
create function public.name_particle(word text) returns boolean
language sql immutable strict set search_path = '' as $$
  select public.name_key(word) in ('DE', 'DEL', 'LA', 'LAS', 'LOS', 'SAN', 'SANTA')
$$;

-- Where one surname starting at word i can end (exclusive): "Diaz", "de la Cruz", "Montes de Oca".
create function public.surname_ends(w text[], i int) returns int[]
language plpgsql immutable strict set search_path = '' as $$
declare
  n constant int := cardinality(w);
  j int := i;
  p int;
  ends int[] := '{}';
begin
  while j <= n and public.name_particle(w[j]) loop j := j + 1; end loop;
  if j > n then return ends; end if;
  ends := ends || (j + 1);
  p := j + 1;
  while p <= n and public.name_particle(w[p]) loop p := p + 1; end loop;
  if p > j + 1 and p <= n then ends := ends || (p + 1); end if;
  return ends;
end $$;

-- A surname group like "de la Rosa" whose last word is also a given name can be part of the given
-- names ("María de la Luz"), unless that name is of the other gender ("Ramón de la Rosa").
create function public.surname_group_ambiguous(w text[], s int, e int, lead text) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  head text;
begin
  if not public.name_particle(w[s]) or public.name_key(w[s]) like 'SAN%' then return false; end if;
  head := public.given_gender(w[e - 1]);
  return head is not null and not (lead is not null and head <> lead);
end $$;

/*
 * Splits a full name written given names first. Tries every cut, prefers two surnames (the usual
 * Mexican name), breaks ties with the given-names list, and returns null when it stays a guess:
 *   "Miguel Angel Bautista Diaz"        → Miguel Angel / Bautista / Diaz
 *   "Monserrat Audrey Gomez Del Villar Rodriguez" → Monserrat Audrey / Gomez Del Villar / Rodriguez
 *   "Ana Solís"                         → Ana / Solís / ''
 *   "Juan Carlos Pérez", "María de la Luz Hernández", "J Jesus Aguilar" → null
 */
create function public.split_contact_name(full_name text) returns text[]
language plpgsql stable strict set search_path = '' as $$
declare
  w constant text[] := regexp_split_to_array(btrim(full_name), '[[:space:]]+');
  n constant int := cardinality(w);
  lead text;
  cands jsonb := '[]';
  pool jsonb;
  narrowed jsonb;
  pick jsonb;
  e1 int;
  e2 int;
  all_names boolean;
begin
  if btrim(full_name) = '' or n < 2 then return null; end if;
  for i in 1..n loop
    if w[i] !~ '^[[:alpha:]]{2,}$' or public.name_key(w[i]) = 'Y' then return null; end if;
  end loop;
  lead := public.given_gender(w[1]);
  for k in 1..n - 1 loop
    continue when public.name_particle(w[1]) or public.name_particle(w[k]);
    all_names := true;
    for i in 1..k loop
      if not public.name_particle(w[i]) and public.given_gender(w[i]) is null then all_names := false; end if;
    end loop;
    foreach e1 in array public.surname_ends(w, k + 1) loop
      if e1 = n + 1 then
        cands := cands || jsonb_build_object(
          'given', array_to_string(w[1:k], ' '), 'p', array_to_string(w[k + 1:n], ' '), 'm', '',
          'two', false, 'all', all_names, 'gp', false,
          'amb', public.surname_group_ambiguous(w, k + 1, e1, lead));
      else
        foreach e2 in array public.surname_ends(w, e1) loop
          continue when e2 <> n + 1;
          cands := cands || jsonb_build_object(
            'given', array_to_string(w[1:k], ' '), 'p', array_to_string(w[k + 1:e1 - 1], ' '),
            'm', array_to_string(w[e1:n], ' '), 'two', true, 'all', all_names,
            'gp', e1 = k + 2 and public.given_gender(w[k + 1]) is not null,
            'amb', public.surname_group_ambiguous(w, k + 1, e1, lead)
              or public.surname_group_ambiguous(w, e1, n + 1, lead));
        end loop;
      end if;
    end loop;
  end loop;

  select coalesce(jsonb_agg(c), '[]') into pool from jsonb_array_elements(cands) c where (c ->> 'two')::boolean;
  if jsonb_array_length(pool) > 1 then
    -- A paternal surname that is a common given name loses ("Maria Teresa / Gutierrez / de Hoyos").
    select coalesce(jsonb_agg(c), '[]') into narrowed from jsonb_array_elements(pool) c where not (c ->> 'gp')::boolean;
    if jsonb_array_length(narrowed) > 0 then pool := narrowed; end if;
  end if;
  if jsonb_array_length(pool) > 1 then
    -- Given names come from the list ("Candido / Chavez / Montes de Oca").
    select coalesce(jsonb_agg(c), '[]') into narrowed from jsonb_array_elements(pool) c where (c ->> 'all')::boolean;
    if jsonb_array_length(narrowed) = 1 then pool := narrowed; end if;
  end if;
  if jsonb_array_length(pool) = 0 then
    -- One surname only ("Ana Solís"): the first word must be a given name and the surname must not.
    pool := cands;
    if jsonb_array_length(pool) <> 1 or lead is null
      or public.given_gender(pool -> 0 ->> 'p') is not null then
      return null;
    end if;
  end if;
  if jsonb_array_length(pool) <> 1 then return null; end if;
  pick := pool -> 0;
  if (pick ->> 'amb')::boolean then return null; end if;
  -- "Juan Carlos Pérez" may be a person with one surname.
  if n = 3 and (pick ->> 'two')::boolean and public.given_gender(w[2]) is not null then return null; end if;
  return array[pick ->> 'given', pick ->> 'p', pick ->> 'm'];
end $$;

-- Gender from structured given names: the first name leads ("José María", "María de Jesús"); a later
-- clear name of the other gender ("Gary Yoselin") or an unknown first name without agreement → null.
-- Same rules as web/src/lib/crm/gender/cdmx.ts.
create function public.gender_from_given_names(first_names text) returns text
language plpgsql stable strict set search_path = '' as $$
declare
  parts constant text[] := regexp_split_to_array(btrim(first_names), '[[:space:]]+');
  n constant int := cardinality(parts);
  names text[] := '{}';
  key text;
  lead text;
  later text[];
begin
  if btrim(first_names) = '' then return null; end if;
  for i in 1..n loop
    key := public.name_key(parts[i]);
    if key in ('DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y') then
      if i = 1 or i = n then return null; end if;
      continue;
    end if;
    if parts[i] !~ '^[[:alpha:]]{2,40}$' then return null; end if;
    names := names || key;
  end loop;
  if cardinality(names) not between 1 and 4 then return null; end if;
  lead := public.given_gender(names[1]);
  select coalesce(array_agg(distinct g.gender), '{}') into later
  from unnest(names[2:]) as later_name
  join public.given_names g on g.name = later_name
  where later_name not in ('MARIA', 'JOSE', 'JESUS', 'GUADALUPE', 'CARMEN', 'ROSARIO', 'ANGELES', 'LUZ',
    'DOLORES', 'CONCEPCION', 'SOCORRO', 'MERCEDES', 'PILAR', 'CRUZ', 'TRINIDAD', 'REFUGIO', 'ASCENCION');
  if lead is not null then
    return case when later = '{}' or later = array[lead] then lead end;
  end if;
  return case when cardinality(later) = 1 then later[1] end;
end $$;

-- RENAPO check digit.
create function public.curp_check_digit_ok(curp text) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare
  dict constant text := '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  total int := 0;
  v int;
begin
  if curp !~ '^[A-Z]{4}[0-9]{6}[HMX][A-Z]{5}[0-9A-Z][0-9]$' then return false; end if;
  for i in 1..17 loop
    v := strpos(dict, substr(curp, i, 1)) - 1;
    if v < 0 then return false; end if;
    total := total + v * (19 - i);
  end loop;
  return ((10 - total % 10) % 10)::text = substr(curp, 18, 1);
end $$;

-- SAT check digit (same as rfcCheckDigitOk in web/src/lib/crm/identity-hints.ts).
create function public.rfc_check_digit_ok(rfc text) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare
  chars constant text := '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ';
  base text;
  total int := 0;
  rest int;
begin
  if rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' and rfc !~ '^[A-ZÑ&]{3}[0-9]{6}[A-Z0-9]{3}$' then
    return false;
  end if;
  base := case when length(rfc) = 12 then ' ' || left(rfc, 11) else left(rfc, 12) end;
  for i in 1..12 loop
    total := total + (strpos(chars, substr(base, i, 1)) - 1) * (14 - i);
  end loop;
  rest := total % 11;
  return right(rfc, 1) = case rest when 0 then '0' when 1 then 'A' else (11 - rest)::text end;
end $$;

-- The RFC's letters belong to this name: 1st = paternal surname, 3rd = maternal, 4th = given name
-- (the second one after José or María). SAT writes X for a missing letter. Same as rfcMatchesName.
create function public.rfc_matches_name(rfc text, first_names text, last_name_1 text, last_name_2 text)
returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  particles constant text[] := string_to_array('DA DAS DE DEL DER DI DIE EL LA LAS LE LES LOS MAC MC VAN VON Y', ' ');
  given text[];
  first text;
  expected text[];
  surname text;
begin
  if rfc is null or rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' then return false; end if;
  expected := '{}';
  foreach surname in array array[coalesce(last_name_1, ''), coalesce(last_name_2, '')] loop
    expected := expected || coalesce((
      select left(word, 1)
      from unnest(regexp_split_to_array(btrim(regexp_replace(upper(regexp_replace(normalize(surname, NFD),
        '[̀-ͯ]', '', 'g')), '[^A-Z ]', ' ', 'g')), ' +')) with ordinality as t(word, at)
      where word <> '' and not (word = any(particles))
      order by at limit 1), '');
  end loop;
  given := array_remove(regexp_split_to_array(btrim(regexp_replace(upper(regexp_replace(
    normalize(coalesce(first_names, ''), NFD), '[̀-ͯ]', '', 'g')), '[^A-Z ]', ' ', 'g')), ' +'), '');
  first := case when cardinality(given) > 1 and given[1] in ('JOSE', 'J', 'MARIA', 'MA', 'M')
    then given[2] else given[1] end;
  if expected[1] = '' or coalesce(first, '') = '' then return false; end if;
  return (substr(rfc, 1, 1) in ('X', expected[1]))
    and (substr(rfc, 3, 1) in ('X', expected[2]))
    and (substr(rfc, 4, 1) in ('X', left(first, 1)));
end $$;

-- YYMMDD → the only date that makes an adult (18 to 99) today, else null. Same as birthDateFromRfc.
create function public.adult_birth_date(yymmdd text, today date) returns date
language plpgsql immutable strict set search_path = '' as $$
declare
  picked date;
  born date;
begin
  foreach born in array array[
    case when to_char(to_date('19' || yymmdd, 'YYYYMMDD'), 'YYMMDD') = yymmdd then to_date('19' || yymmdd, 'YYYYMMDD') end,
    case when to_char(to_date('20' || yymmdd, 'YYYYMMDD'), 'YYMMDD') = yymmdd then to_date('20' || yymmdd, 'YYYYMMDD') end
  ] loop
    continue when born is null or born > today
      or extract(year from age(today, born)) not between 18 and 99;
    if picked is not null then return null; end if;
    picked := born;
  end loop;
  return picked;
exception when others then
  return null;
end $$;

create function public.contact_identity() returns trigger
language plpgsql set search_path = '' as $$
declare
  today constant date := (now() at time zone 'America/Mexico_City')::date;
  curp constant text := upper(btrim(coalesce(new.curp, '')));
  rfc constant text := upper(btrim(coalesce(new.rfc, '')));
  century int;
  born date;
begin
  if new.person_type = 'moral' then return new; end if;
  if curp <> '' and public.curp_check_digit_ok(curp) then
    century := case when substr(curp, 17, 1) ~ '[0-9]' then 1900 else 2000 end;
    begin
      born := make_date(century + substr(curp, 5, 2)::int, substr(curp, 7, 2)::int, substr(curp, 9, 2)::int);
    exception when others then born := null;
    end;
    new.birth_date := coalesce(new.birth_date, born);
    new.person_type := coalesce(new.person_type, 'fisica');
    if coalesce(btrim(new.gender), '') = '' then
      new.gender := case substr(curp, 11, 1) when 'H' then 'masculino' when 'M' then 'femenino' else new.gender end;
    end if;
    if substr(curp, 12, 2) <> 'NE' then
      new.nationality := coalesce(nullif(btrim(new.nationality), ''), 'Mexicana');
      new.birth_country := coalesce(nullif(btrim(new.birth_country), ''), 'México');
    end if;
  end if;
  if length(rfc) = 13 and public.rfc_check_digit_ok(rfc)
    and public.rfc_matches_name(rfc, new.first_names, new.last_name_1, new.last_name_2) then
    new.person_type := coalesce(new.person_type, 'fisica');
    new.birth_date := coalesce(new.birth_date, public.adult_birth_date(substr(rfc, 5, 6), today));
    if coalesce(btrim(new.fiscal_name), '') = '' and btrim(new.name) <> '' then
      new.fiscal_name := new.name;
    end if;
  end if;
  -- A CURP that is there but unreadable says nothing; then the name does not decide either.
  if coalesce(btrim(new.gender), '') = '' and curp = '' and new.first_names is not null then
    new.gender := public.gender_from_given_names(new.first_names);
  end if;
  return new;
end $$;

-- Runs after contacts_full_name (triggers fire by name), so it sees the split name.
create trigger contacts_identity
  before insert or update of name, first_names, last_name_1, last_name_2, person_type, rfc, curp
  on public.contacts
  for each row execute function public.contact_identity();

create or replace function public.contact_full_name() returns trigger
language plpgsql set search_path = '' as $$
declare
  combined text := concat_ws(' ', nullif(btrim(new.first_names), ''),
    nullif(btrim(new.last_name_1), ''), nullif(btrim(new.last_name_2), ''));
  previous text;
  parts_changed boolean;
  inferred text[];
begin
  if new.person_type = 'moral' then return new; end if;
  if tg_op = 'INSERT' then
    if combined = '' then
      inferred := public.split_contact_name(new.name);
      if inferred is not null then
        new.first_names := inferred[1];
        new.last_name_1 := inferred[2];
        new.last_name_2 := nullif(inferred[3], '');
        new.name := concat_ws(' ', inferred[1], inferred[2], nullif(inferred[3], ''));
      end if;
      return new;
    end if;
    if btrim(new.name) <> '' and new.name is distinct from combined then
      raise exception 'name parts require a complete explicit name' using errcode = '22023';
    end if;
    new.name := combined;
    return new;
  end if;
  previous := concat_ws(' ', nullif(btrim(old.first_names), ''),
    nullif(btrim(old.last_name_1), ''), nullif(btrim(old.last_name_2), ''));
  parts_changed := new.first_names is distinct from old.first_names
    or new.last_name_1 is distinct from old.last_name_1 or new.last_name_2 is distinct from old.last_name_2;
  if parts_changed then
    -- Explicit removal of supplemental parts (including a guarded import rollback) retains the literal name.
    if combined = '' and new.name is not distinct from old.name then return new; end if;
    if old.name is distinct from previous and new.name is not distinct from old.name
      and new.name is distinct from combined then
      raise exception 'legacy name requires complete explicit parts' using errcode = '22023';
    end if;
    if new.name is distinct from old.name and new.name is distinct from combined then
      raise exception 'name parts require a complete explicit name' using errcode = '22023';
    end if;
    if combined = '' then raise exception 'name cannot be empty' using errcode = '22023'; end if;
    new.name := combined;
  elsif new.name is distinct from old.name and previous <> '' and new.name is distinct from combined then
    raise exception 'structured name requires explicit parts' using errcode = '22023';
  end if;
  -- In particular, person_type-only changes retain an unknown legacy name byte for byte.
  return new;
end $$;

drop function public.split_three_word_name(text);

-- Existing people: split the names that are clear (contacts_identity then fills from them) ...
with inferred as (
  select id, public.split_contact_name(name) as parts
  from public.contacts
  where person_type is distinct from 'moral'
    and first_names is null and last_name_1 is null and last_name_2 is null
)
update public.contacts as contact
set first_names = inferred.parts[1],
    last_name_1 = inferred.parts[2],
    last_name_2 = nullif(inferred.parts[3], ''),
    name = concat_ws(' ', inferred.parts[1], inferred.parts[2], nullif(inferred.parts[3], ''))
from inferred
where contact.id = inferred.id and inferred.parts is not null;

-- ... and run contacts_identity on everyone it can fill now.
update public.contacts
set rfc = rfc
where person_type is distinct from 'moral'
  and (
    (length(btrim(coalesce(curp, ''))) = 18 and public.curp_check_digit_ok(upper(btrim(curp))))
    or (length(btrim(coalesce(rfc, ''))) = 13 and public.rfc_check_digit_ok(upper(btrim(rfc)))
        and public.rfc_matches_name(upper(btrim(rfc)), first_names, last_name_1, last_name_2)
        and (fiscal_name is null or birth_date is null or person_type is null))
    or (coalesce(btrim(gender), '') = '' and coalesce(btrim(curp), '') = ''
        and public.gender_from_given_names(first_names) is not null)
  );

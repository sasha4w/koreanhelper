-- Fusion du thème doublon « émotion » (1 mot) dans « émotions » (28 mots).
update public.vocabulaire
set theme = 'émotions'
where theme = 'émotion';

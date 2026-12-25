-- La revisione resta associata alle domande e alle prese visione del collaudo.
insert into fl24.privacy_versions (version, released)
select '2.4.0', greatest(clock_timestamp(), max(released) + interval '1 microsecond')
from fl24.privacy_versions
on conflict (version) do nothing;

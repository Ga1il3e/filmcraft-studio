# Real people

Cut-outs of the clinics' own doctors and staff, supplied by the clinic and keyed
out with `posters/cutout.py --thr 238`. **Use these before generating anyone.**
A real doctor on a clinic's poster is worth more than any AI stand-in, and the
clinics recognise their own people.

| file | who | clinic |
| --- | --- | --- |
| dr-shankar-baral.png | Dr. Shankar Baral, white coat, arms crossed | Pokhara-Gastro |
| dr-shankar-baral-suit.png | Dr. Shankar Baral, grey suit, hands clasped | Pokhara-Gastro |

Place one with `"bleed": {"art": "posters/examples/people/<file>", "cut": true}`.
`cut` tells the engine it is a figure standing on the page, not a photograph to
be cropped and faded: bottom-anchored, contained, no gradient over him.

Never invent a doctor for a clinic that has supplied one, and never put a real
person's face on a poster for a treatment or claim the clinic has not approved.

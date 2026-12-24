"""Where each ticket goes from its blocking links (RAD-214)."""

import uuid

from radicle.docket.services.milestone_waves import place

A, B, C, D = (uuid.uuid4() for _ in range(4))


def test_a_ticket_goes_after_the_last_one_that_blocks_it() -> None:
    assert place({}, {A: set(), B: {A}, C: {A, B}, D: set()}) == {A: 1, B: 2, C: 3, D: 1}


def test_a_moved_ticket_stays_and_the_ones_it_blocks_follow() -> None:
    assert place({A: 3}, {A: set(), B: {A}, C: {B}}) == {A: 3, B: 4, C: 5}
    assert place({C: 1}, {A: set(), B: {A}, C: {B}}) == {A: 1, B: 2, C: 1}


def test_a_circle_still_gives_every_ticket_a_wave() -> None:
    waves = place({}, {A: {C}, B: {A}, C: {B}, D: {C}})
    assert set(waves) == {A, B, C, D} and all(1 <= w <= 4 for w in waves.values())
    assert waves[D] > waves[C]

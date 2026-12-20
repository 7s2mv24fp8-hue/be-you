# [AUTO-TRAINED] Real drum patterns from Groove MIDI Dataset (CC BY 4.0)
"""
BeYou Studio — Built-in Music AI Engine v2 (Server-side)

A comprehensive music production AI with deep knowledge of:
  - 20 genres with multiple authentic pattern variations
  - Music theory: scales, chord progressions, melody generation
  - Mood intelligence: velocity, density, texture modifiers
  - BPM-aware humanization and groove quantization
  - Conversational producer-style response messages
  - Song structure awareness (verse, chorus, bridge hints)
  - Real drummer patterns from Google Magenta Groove MIDI Dataset
    (run `python scripts/train_from_groove.py` to train with real music)

No external LLM or API keys required. Runs entirely on-server.
"""

import math
import random
import re
from typing import Dict, List, Any, Optional, Tuple

# Real-data blending layer (gracefully no-ops if training hasn't been run)
try:
    from backend.pattern_learner import get_best_pattern as _get_real_pattern, is_trained as _is_trained
except ImportError:
    try:
        from pattern_learner import get_best_pattern as _get_real_pattern, is_trained as _is_trained
    except ImportError:
        _get_real_pattern = None
        _is_trained = lambda: False

# ─────────────────────────────────────────────────────────────────────────────
# MUSIC THEORY ENGINE
# ─────────────────────────────────────────────────────────────────────────────

# Chromatic scale degree names
NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

# Scale interval patterns (semitones from root)
SCALES = {
    'major':             [0, 2, 4, 5, 7, 9, 11],
    'minor':             [0, 2, 3, 5, 7, 8, 10],
    'dorian':            [0, 2, 3, 5, 7, 9, 10],
    'phrygian':          [0, 1, 3, 5, 7, 8, 10],
    'phrygian_dominant': [0, 1, 4, 5, 7, 8, 10],
    'lydian':            [0, 2, 4, 6, 7, 9, 11],
    'mixolydian':        [0, 2, 4, 5, 7, 9, 10],
    'pentatonic_min':    [0, 3, 5, 7, 10],
    'pentatonic_maj':    [0, 2, 4, 7, 9],
    'blues':             [0, 3, 5, 6, 7, 10],
    'harmonic_minor':    [0, 2, 3, 5, 7, 8, 11],
    'melodic_minor':     [0, 2, 3, 5, 7, 9, 11],
    'whole_tone':        [0, 2, 4, 6, 8, 10],
    'yaman':             [0, 2, 4, 6, 7, 9, 11],   # Kalyan thaat / Lydian evening raga
    'bhairav':           [0, 1, 4, 5, 7, 8, 11],   # Double harmonic morning raga
}

# Genre -> preferred scales (old/classic to modern/global)
GENRE_SCALES = {
    'baroque':    ['harmonic_minor', 'major', 'minor'],
    'classical':  ['major', 'harmonic_minor', 'melodic_minor'],
    'blues':      ['blues', 'mixolydian', 'pentatonic_min'],
    'soul':       ['pentatonic_maj', 'dorian', 'major'],
    'funk':       ['dorian', 'mixolydian', 'blues'],
    'disco':      ['major', 'dorian', 'minor'],
    'boom_bap':   ['minor', 'dorian', 'blues'],
    'uk_garage':  ['minor', 'dorian', 'major'],
    'indian':     ['yaman', 'bhairav', 'phrygian_dominant'],
    'cinematic':  ['lydian', 'minor', 'harmonic_minor'],
    'trap':       ['minor', 'phrygian', 'pentatonic_min'],
    'drill':      ['minor', 'phrygian', 'harmonic_minor'],
    'hip-hop':    ['minor', 'pentatonic_min', 'blues'],
    'lo-fi':      ['major', 'dorian', 'pentatonic_maj'],
    'house':      ['minor', 'dorian', 'major'],
    'techno':     ['minor', 'phrygian', 'whole_tone'],
    'dnb':        ['minor', 'pentatonic_min', 'dorian'],
    'reggaeton':  ['minor', 'phrygian_dominant', 'dorian'],
    'afrobeats':  ['major', 'mixolydian', 'pentatonic_maj'],
    'synthwave':  ['minor', 'dorian', 'harmonic_minor'],
    'phonk':      ['phrygian', 'minor', 'harmonic_minor'],
    'ambient':    ['lydian', 'major', 'dorian'],
    'r&b':        ['dorian', 'minor', 'pentatonic_min'],
    'pop':        ['major', 'mixolydian', 'pentatonic_maj'],
    'rock':       ['minor', 'pentatonic_min', 'blues'],
    'jazz':       ['dorian', 'mixolydian', 'melodic_minor'],
    'uk garage':  ['minor', 'dorian', 'major'],
    'electronic': ['minor', 'dorian', 'major'],
    'latin':      ['dorian', 'phrygian_dominant', 'minor'],
    'gospel':     ['major', 'mixolydian', 'pentatonic_maj'],
}

# Chord progression patterns (scale degrees, 1-indexed)
CHORD_PROGRESSIONS = {
    'baroque':    [[1, 4, 5, 1], [1, 6, 4, 5], [1, 5, 6, 3]],
    'classical':  [[1, 4, 5, 1], [1, 2, 5, 1], [1, 6, 2, 5]],
    'blues':      [[1, 1, 4, 5], [1, 4, 1, 5], [1, 5, 4, 1]],
    'soul':       [[1, 6, 2, 5], [4, 3, 2, 1], [1, 4, 6, 5]],
    'funk':       [[1, 4, 1, 4], [1, 7, 4, 1], [2, 5, 2, 5]],
    'disco':      [[1, 4, 5, 4], [6, 2, 5, 1], [1, 6, 4, 5]],
    'boom_bap':   [[2, 5, 1, 6], [1, 7, 6, 5], [1, 4, 2, 5]],
    'uk_garage':  [[1, 7, 6, 7], [2, 5, 1, 6], [1, 4, 6, 5]],
    'indian':     [[1, 2, 1, 5], [1, 5, 4, 1], [1, 7, 1, 5]],
    'cinematic':  [[1, 6, 3, 7], [6, 4, 1, 5], [1, 4, 6, 5]],
    'trap':       [[1, 6, 3, 7], [1, 5, 6, 4], [6, 4, 1, 5]],
    'drill':      [[1, 6, 2, 5], [1, 7, 6, 5], [1, 2, 1, 6]],
    'phonk':      [[1, 2, 1, 6], [1, 6, 2, 5], [1, 7, 6, 5]],
    'hip-hop':    [[1, 4, 5, 1], [2, 5, 1, 6], [1, 6, 4, 5]],
    'lo-fi':      [[1, 6, 4, 5], [2, 5, 1, 4], [6, 4, 1, 5]],
    'house':      [[1, 5, 6, 4], [2, 5, 1, 1], [1, 4, 6, 5]],
    'pop':        [[1, 5, 6, 4], [1, 4, 1, 5], [6, 4, 1, 5]],
    'r&b':        [[1, 4, 6, 5], [2, 5, 1, 6], [1, 7, 6, 5]],
    'jazz':       [[2, 5, 1, 6], [1, 6, 2, 5], [3, 6, 2, 5]],
    'synthwave':  [[6, 4, 1, 5], [1, 6, 4, 5], [1, 7, 6, 4]],
    'afrobeats':  [[1, 5, 6, 4], [1, 4, 5, 4], [6, 4, 1, 5]],
    'reggaeton':  [[6, 4, 1, 5], [1, 7, 6, 5], [1, 4, 6, 5]],
    'default':    [[1, 5, 6, 4], [2, 5, 1, 1], [1, 4, 5, 1]],
}

# ─────────────────────────────────────────────────────────────────────────────
# GENRE DATABASE — 20 GENRES WITH MULTIPLE AUTHENTIC PATTERN SETS
# ─────────────────────────────────────────────────────────────────────────────

CHANNELS = ['Kick', 'Clap', 'Hi-Hat C', 'Hi-Hat O', 'Snare', 'Tom', 'Bass', 'Lead']

GENRE_DB: Dict[str, Dict[str, Any]] = {
    'trap': {
        'bpm_range': (130, 150),
        'swing': 0.05,
        'pattern_sets': [
            {   # Classic Travis Scott style
                'Kick':     [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,1,0,0],
            },
            {   # Metro Boomin style — syncopated kicks
                'Kick':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,1],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,0],
                'Hi-Hat O': [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
            },
            {   # Minimalwave trap — Future style
                'Kick':     [1,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,1,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [0,1,1,1, 0,1,1,1, 0,1,1,1, 0,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,1,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.92,'Clap':0.76,'Hi-Hat C':0.68,'Hi-Hat O':0.58,'Snare':0.80,'Tom':0.65,'Bass':0.95,'Lead':0.70},
        'pan':  {'Kick':0.0,'Clap':-0.05,'Hi-Hat C':0.22,'Hi-Hat O':0.30,'Snare':0.0,'Tom':-0.18,'Bass':0.0,'Lead':0.12},
        'tips': [
            'Layer your 808 with a short sine kick for punch and sub depth',
            'Try pitch-sliding the Bass via the Piano Roll for that classic trap feel',
            'Add a reverse clap before the drop for maximum tension',
            'Use rapid hi-hat rolls at 1/32nd note speed on beat 4',
            'Stack multiple hi-hat patterns at different velocities for texture',
        ],
        'emoji': '',
        'description': 'Hard-hitting southern trap with heavy 808 sub bass',
    },
    'drill': {
        'bpm_range': (138, 145),
        'swing': 0.03,
        'pattern_sets': [
            {   # UK Drill — Dark and menacing
                'Kick':     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Hi-Hat C': [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
                'Lead':     [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
            },
            {   # NY Drill — Chunky and aggressive
                'Kick':     [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,1,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Hi-Hat C': [1,1,0,1, 1,0,1,1, 0,1,1,0, 1,0,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,1,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,1,0,0, 0,0,0,1, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.90,'Clap':0.80,'Hi-Hat C':0.72,'Hi-Hat O':0.60,'Snare':0.88,'Tom':0.70,'Bass':0.94,'Lead':0.68},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.18,'Hi-Hat O':0.25,'Snare':0.0,'Tom':-0.20,'Bass':0.0,'Lead':0.15},
        'tips': [
            'Use the sliding 808 technique — pitch bend the bass down a semi-step after attack',
            'Add triplet hi-hat stutter every 4 bars for that authentic drill bounce',
            'Drill snares hit hardest slightly off-grid — add 2ms of swing',
            'Minor key melodies under the bass line create the drill atmosphere',
        ],
        'emoji': '',
        'description': 'Dark UK/NY drill with sliding 808s and aggressive hi-hats',
    },
    'hip-hop': {
        'bpm_range': (82, 96),
        'swing': 0.10,
        'pattern_sets': [
            {   # Golden Era Boom Bap
                'Kick':     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,1,0,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
            },
            {   # Modern hip-hop — Kendrick style
                'Kick':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,0,1, 1,0,0,1, 1,0,1,0, 1,1,0,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,1],
                'Bass':     [1,0,0,0, 0,1,0,0, 1,0,0,0, 0,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
            {   # Jazzy hip-hop — J Dilla influenced
                'Kick':     [1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 0,1,0,1, 1,0,0,1, 0,1,0,1],
                'Hi-Hat O': [0,0,0,1, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,0,0,1, 0,0,0,0],
                'Lead':     [0,0,0,1, 0,0,0,0, 1,0,0,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.74,'Hi-Hat C':0.65,'Hi-Hat O':0.55,'Snare':0.82,'Tom':0.62,'Bass':0.90,'Lead':0.68},
        'pan':  {'Kick':0.0,'Clap':-0.05,'Hi-Hat C':0.15,'Hi-Hat O':0.22,'Snare':0.0,'Tom':-0.15,'Bass':0.0,'Lead':0.10},
        'tips': [
            'Add 55-65% swing for authentic boom bap groove — the 16th notes land late',
            'Layer the kick with a short vinyl boom sample for that lo-fi character',
            'Use open hi-hat on the "and" of beat 2 — essential hip-hop texture',
            'Try a sampled Rhodes or dusty piano chop on the Lead channel',
            'Ghost notes on the snare with velocity 0.25-0.35 add professional depth',
        ],
        'emoji': '',
        'description': 'Classic boom bap to modern hip-hop grooves',
    },
    'lo-fi': {
        'bpm_range': (72, 86),
        'swing': 0.15,
        'pattern_sets': [
            {   # Lazy Sunday lo-fi
                'Kick':     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
            },
            {   # Jazz-influenced lo-fi
                'Kick':     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,0,0, 1,0,0,0],
                'Lead':     [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.82,'Clap':0.68,'Hi-Hat C':0.55,'Hi-Hat O':0.48,'Snare':0.72,'Tom':0.50,'Bass':0.78,'Lead':0.74},
        'pan':  {'Kick':0.0,'Clap':-0.08,'Hi-Hat C':0.18,'Hi-Hat O':0.20,'Snare':0.0,'Tom':-0.10,'Bass':0.0,'Lead':0.14},
        'tips': [
            'Add vinyl crackle and noise on a separate channel for warmth',
            'Use heavy swing (15%) on the hi-hats for that lazy lo-fi feel',
            'Detune the Lead slightly for a nostalgic tape saturation effect',
            'Layer soft jazz piano chords under the bass line for depth',
            'Reduce high frequencies with a gentle low-pass filter on the master',
        ],
        'emoji': '',
        'description': 'Warm, hazy lo-fi with jazzy swing and vinyl texture',
    },
    'house': {
        'bpm_range': (122, 128),
        'swing': 0.02,
        'pattern_sets': [
            {   # Classic four-on-the-floor
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Hi-Hat O': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Lead':     [0,1,0,0, 0,1,0,0, 0,1,0,0, 0,1,0,0],
            },
            {   # Deep house — Soulful
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,1, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,1,0, 0,0,1,0, 1,0,1,0, 0,0,1,0],
                'Lead':     [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,1,0,0],
            },
            {   # Tech house — Driving groove
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,0,1, 1,0,1,1, 1,1,0,1, 1,0,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
                'Lead':     [0,0,0,0, 0,1,0,0, 0,0,0,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.95,'Clap':0.72,'Hi-Hat C':0.60,'Hi-Hat O':0.55,'Snare':0.78,'Tom':0.58,'Bass':0.85,'Lead':0.70},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.25,'Hi-Hat O':-0.25,'Snare':0.0,'Tom':-0.15,'Bass':0.0,'Lead':0.10},
        'tips': [
            'The four-on-the-floor kick is sacred — never break it in the drop!',
            'Offbeat hi-hats create the classic house shuffle feeling',
            'Add a funky bassline with octave jumps in the Piano Roll',
            'Sidechain compress the Lead to the kick for that pumping effect',
            'Layer a vocal chop on the Lead for uplifting diva house vibes',
        ],
        'emoji': '',
        'description': 'Soulful to tech house with four-on-the-floor energy',
    },
    'techno': {
        'bpm_range': (130, 138),
        'swing': 0.0,
        'pattern_sets': [
            {   # Industrial Detroit techno
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,0,1],
                'Bass':     [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
            {   # Minimal Berlin techno
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,1,0, 0,0,0,1, 1,0,0,0, 0,1,0,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.95,'Clap':0.70,'Hi-Hat C':0.62,'Hi-Hat O':0.50,'Snare':0.78,'Tom':0.72,'Bass':0.88,'Lead':0.60},
        'pan':  {'Kick':0.0,'Clap':0.05,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.25,'Bass':0.0,'Lead':0.08},
        'tips': [
            'Keep the kick industrial and heavy — it drives the entire floor',
            'Use acid bassline with resonant filter sweeps for classic 303 sound',
            'Minimal variations — techno is about subtle evolution over 8+ bars',
            'Add long reverb tails on the clap for Berlin-warehouse depth',
        ],
        'emoji': '',
        'description': 'Hard industrial techno from Detroit to Berlin',
    },
    'dnb': {
        'bpm_range': (170, 178),
        'swing': 0.05,
        'pattern_sets': [
            {   # Rolling liquid DnB
                'Kick':     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,1,0,0, 0,0,0,0, 0,0,0,1],
            },
            {   # Neuro/Dark DnB — Complex
                'Kick':     [1,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,0,1, 0,1,1,0, 1,0,1,1, 0,1,0,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,0,1],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,0,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.90,'Clap':0.76,'Hi-Hat C':0.65,'Hi-Hat O':0.58,'Snare':0.85,'Tom':0.68,'Bass':0.92,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.18,'Hi-Hat O':-0.18,'Snare':0.0,'Tom':-0.22,'Bass':0.0,'Lead':0.12},
        'tips': [
            'The Amen break feel comes from the specific kick-snare spacing',
            'Use a Reese bass (two detuned saws) with LFO for classic DnB growl',
            'At 174 BPM, keep patterns tight — the speed does the work',
            'Add a fast break fill every 4 bars using the Tom channel',
        ],
        'emoji': '',
        'description': 'Fast-paced drum and bass from liquid to neurofunk',
    },
    'reggaeton': {
        'bpm_range': (92, 100),
        'swing': 0.0,
        'pattern_sets': [
            {   # Classic Dembow rhythm
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.90,'Clap':0.82,'Hi-Hat C':0.60,'Hi-Hat O':0.50,'Snare':0.85,'Tom':0.55,'Bass':0.88,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.15,'Hi-Hat O':0.18,'Snare':0.0,'Tom':-0.12,'Bass':0.0,'Lead':0.08},
        'tips': [
            'The dembow rhythm is the soul — snare on the "and" of 2 and 4',
            'Keep the kick four-on-the-floor for maximum bounce',
            'Short punchy bass with space for vocal tracks to breathe',
            'Layer a percussion loop on the Tom for authentic texture',
        ],
        'emoji': '',
        'description': 'Latin dembow with infectious rhythmic bounce',
    },
    'afrobeats': {
        'bpm_range': (100, 112),
        'swing': 0.08,
        'pattern_sets': [
            {   # Afropop — Wizkid style
                'Kick':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,1, 0,0,1,0, 0,1,0,0, 0,0,1,0],
                'Hi-Hat C': [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
            },
            {   # Amapiano style
                'Kick':     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,0,1, 0,1,1,0, 1,0,1,1, 0,1,0,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,0,0,1, 0,0,1,0, 0,1,0,0, 0,0,0,1],
            },
        ],
        'mix':  {'Kick':0.85,'Clap':0.78,'Hi-Hat C':0.72,'Hi-Hat O':0.60,'Snare':0.80,'Tom':0.75,'Bass':0.82,'Lead':0.74},
        'pan':  {'Kick':0.0,'Clap':0.05,'Hi-Hat C':0.15,'Hi-Hat O':-0.15,'Snare':0.0,'Tom':-0.20,'Bass':0.0,'Lead':0.10},
        'tips': [
            'Afrobeats is all about polyrhythm — layer log drums on the Tom',
            'Add swing to the hi-hats for a natural, human feel',
            'Keep the bass melodic and bouncy — not just sub frequencies',
            'Use a marimba or kalimba sound on the Lead for authenticity',
        ],
        'emoji': '',
        'description': 'Polyrhythmic afrobeats from afropop to amapiano',
    },
    'synthwave': {
        'bpm_range': (116, 126),
        'swing': 0.02,
        'pattern_sets': [
            {   # Classic 80s retrowave
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
            {   # Outrun — Kavinsky style
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [1,0,1,0, 0,1,0,0, 1,0,1,0, 0,1,0,0],
                'Lead':     [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.72,'Hi-Hat C':0.58,'Hi-Hat O':0.50,'Snare':0.76,'Tom':0.55,'Bass':0.85,'Lead':0.80},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.10,'Bass':0.0,'Lead':0.15},
        'tips': [
            'Use arpeggiated bass patterns for that classic 80s synth vibe',
            'Layer gated reverb on the snare — iconic synthwave sound',
            'Wide, detuned saw pads work great on the Lead channel',
            'Add chorus and delay to everything for that retro sheen',
        ],
        'emoji': '',
        'description': 'Neon-soaked 80s retrowave and outrun sounds',
    },
    'phonk': {
        'bpm_range': (145, 158),
        'swing': 0.0,
        'pattern_sets': [
            {   # Memphis phonk — cowbell and grit
                'Kick':     [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
                'Lead':     [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
            },
            {   # Drift phonk — aggressive
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,1,0, 1,1,1,0, 1,1,1,0, 1,1,1,1],
                'Hi-Hat O': [0,0,0,1, 0,0,0,1, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.90,'Clap':0.74,'Hi-Hat C':0.70,'Hi-Hat O':0.55,'Snare':0.82,'Tom':0.60,'Bass':0.95,'Lead':0.78},
        'pan':  {'Kick':0.0,'Clap':-0.05,'Hi-Hat C':0.20,'Hi-Hat O':0.25,'Snare':0.0,'Tom':-0.15,'Bass':0.0,'Lead':0.08},
        'tips': [
            'Use cowbell samples on the Lead channel for authentic Memphis phonk',
            'Saturate/distort the 808 for that aggressive phonk bass growl',
            'Add vinyl crackle and tape hiss for vintage texture',
            'Use triplet hi-hat patterns for extra bounce and energy',
        ],
        'emoji': '',
        'description': 'Dark Memphis phonk from drift to aggressive styles',
    },
    'ambient': {
        'bpm_range': (60, 80),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat C': [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.55,'Clap':0.40,'Hi-Hat C':0.40,'Hi-Hat O':0.35,'Snare':0.45,'Tom':0.45,'Bass':0.62,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.30,'Hi-Hat O':-0.30,'Snare':0.0,'Tom':-0.20,'Bass':0.0,'Lead':0.25},
        'tips': [
            'Less is more — sparse patterns let the sounds breathe',
            'Use long reverb tails and delay for spacious atmospheres',
            'Slow filter sweeps on the Lead create evolving textures',
            'Try switching the Bass to a gentle pad sound for warmth',
        ],
        'emoji': '',
        'description': 'Sparse, atmospheric textures with long reverb tails',
    },
    'r&b': {
        'bpm_range': (65, 82),
        'swing': 0.12,
        'pattern_sets': [
            {   # Neo-soul R&B — smooth
                'Kick':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 0,1,0,1, 1,0,1,0, 0,1,0,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.82,'Clap':0.70,'Hi-Hat C':0.58,'Hi-Hat O':0.48,'Snare':0.78,'Tom':0.50,'Bass':0.85,'Lead':0.76},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.15,'Hi-Hat O':-0.15,'Snare':0.0,'Tom':-0.10,'Bass':0.0,'Lead':0.12},
        'tips': [
            'Use ghost notes on the snare with low velocity for professional groove',
            'Swing is essential for R&B — try around 60%',
            'Layer a Rhodes or Wurlitzer on the Lead channel',
            'Keep the bass melodic and walking between chord roots',
        ],
        'emoji': '',
        'description': 'Smooth neo-soul and modern R&B grooves',
    },
    'pop': {
        'bpm_range': (100, 128),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
            {   # Modern pop — hyper-produced
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,1],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,0,0, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.85,'Clap':0.78,'Hi-Hat C':0.60,'Hi-Hat O':0.50,'Snare':0.82,'Tom':0.55,'Bass':0.82,'Lead':0.78},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.15,'Hi-Hat O':0.15,'Snare':0.0,'Tom':-0.10,'Bass':0.0,'Lead':0.08},
        'tips': [
            'Pop production is about clarity — give each element its own frequency space',
            'Sidechain the bass to the kick for that punchy, radio-ready sound',
            'Catchy melodic hooks on the Lead channel sell the track',
            'Layer claps with snare for a wide, punchy backbeat',
        ],
        'emoji': '',
        'description': 'Radio-ready pop from classic to modern hyper-pop',
    },
    'rock': {
        'bpm_range': (110, 140),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.75,'Hi-Hat C':0.62,'Hi-Hat O':0.55,'Snare':0.85,'Tom':0.72,'Bass':0.85,'Lead':0.70},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.25,'Bass':0.0,'Lead':0.15},
        'tips': [
            'Rock drums are about power — hit the snare hard on 2 and 4',
            'Use a distorted bass tone for drive and energy',
            'Toms work great for fills — add them at the end of 4-bar phrases',
            'Open hi-hat on beat 4 adds push and energy to the groove',
        ],
        'emoji': '',
        'description': 'Hard-driving rock from indie to punk and alternative',
    },
    'jazz': {
        'bpm_range': (100, 145),
        'swing': 0.20,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat C': [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,0,0, 0,1,0,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.72,'Clap':0.50,'Hi-Hat C':0.68,'Hi-Hat O':0.55,'Snare':0.65,'Tom':0.58,'Bass':0.80,'Lead':0.78},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.25,'Hi-Hat O':-0.25,'Snare':0.0,'Tom':-0.15,'Bass':-0.10,'Lead':0.20},
        'tips': [
            'Ride cymbal pattern (on hi-hat channel) drives jazz — play it swung',
            'Use walking bass on the Bass channel via the Piano Roll',
            'Ghost notes on snare and kick give jazz its conversational feel',
            'Less quantization = more authentic jazz — embrace imperfection',
        ],
        'emoji': '',
        'description': 'Swinging jazz from bebop to smooth and fusion',
    },
    'uk garage': {
        'bpm_range': (130, 136),
        'swing': 0.05,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
                'Lead':     [0,0,0,0, 0,1,0,0, 0,0,0,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.76,'Hi-Hat C':0.68,'Hi-Hat O':0.58,'Snare':0.80,'Tom':0.60,'Bass':0.85,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.18,'Hi-Hat O':-0.18,'Snare':0.0,'Tom':-0.12,'Bass':0.0,'Lead':0.10},
        'tips': [
            '2-step kick pattern is the signature — skip the third beat!',
            'Shuffle the hi-hats heavily for that skippy garage feel',
            'Chopped vocal samples on the Lead channel are classic UK garage',
            'Use a wobbly sub bass with pitch bends for maximum impact',
        ],
        'emoji': '',
        'description': 'Skippy 2-step UK garage with chopped vocals',
    },
    'electronic': {
        'bpm_range': (128, 140),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
                'Lead':     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
            },
        ],
        'mix':  {'Kick':0.92,'Clap':0.74,'Hi-Hat C':0.62,'Hi-Hat O':0.55,'Snare':0.80,'Tom':0.65,'Bass':0.88,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.15,'Bass':0.0,'Lead':0.10},
        'tips': [
            'Build energy with filter automation on the bass and lead',
            'Use risers and sweeps to create tension before drops',
            'Sidechain the bass to the kick for that pumping EDM effect',
            'Layer multiple synth sounds for huge, wide drops',
        ],
        'emoji': '',
        'description': 'High-energy electronic from EDM to electro',
    },
    'latin': {
        'bpm_range': (95, 115),
        'swing': 0.05,
        'pattern_sets': [
            {   # Salsa clave pattern
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.85,'Clap':0.80,'Hi-Hat C':0.65,'Hi-Hat O':0.55,'Snare':0.82,'Tom':0.78,'Bass':0.85,'Lead':0.75},
        'pan':  {'Kick':0.0,'Clap':0.05,'Hi-Hat C':0.15,'Hi-Hat O':-0.15,'Snare':0.0,'Tom':-0.20,'Bass':0.0,'Lead':0.12},
        'tips': [
            'The clave rhythm is the foundation — build everything around it',
            'Layer congas and bongos on the Tom channel for authentic texture',
            'Keep the bass walking and melodic, not just root notes',
            'Use brass stabs on the Lead channel for a Latin jazz feel',
        ],
        'emoji': '',
        'description': 'Spicy Latin rhythms from salsa to bachata',
    },
    'gospel': {
        'bpm_range': (75, 100),
        'swing': 0.10,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,1],
            },
        ],
        'mix':  {'Kick':0.85,'Clap':0.82,'Hi-Hat C':0.60,'Hi-Hat O':0.50,'Snare':0.80,'Tom':0.65,'Bass':0.82,'Lead':0.80},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.15,'Hi-Hat O':-0.15,'Snare':0.0,'Tom':-0.18,'Bass':0.0,'Lead':0.12},
        'tips': [
            'Gospel lives in the space between notes — use rests strategically',
            'Layer choir vocals on the Lead channel for that uplifting gospel sound',
            'Use 7th and 9th chord voicings for authentic gospel harmony',
            'Add a shaker or tambourine on the Clap channel for texture',
        ],
        'emoji': '',
        'description': 'Soulful gospel with uplifting rhythms and harmonies',
    },
    'baroque': {
        'bpm_range': (96, 118),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Tom':      [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Bass':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Lead':     [1,1,1,1, 1,0,1,0, 1,1,1,1, 1,0,1,0],
            },
        ],
        'mix':  {'Kick':0.55,'Clap':0.30,'Hi-Hat C':0.42,'Hi-Hat O':0.30,'Snare':0.35,'Tom':0.62,'Bass':0.76,'Lead':0.82},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.22,'Hi-Hat O':-0.22,'Snare':0.0,'Tom':-0.18,'Bass':-0.10,'Lead':0.16},
        'tips': [
            'Use harmonic minor with a strong V->I cadence for authentic Baroque tension',
            'Layer Harpsichord arpeggios with sustained Strings in counterpoint',
            'Keep velocity balanced and skip heavy swing — Baroque thrives on crisp 16th-note pulse',
        ],
        'emoji': '',
        'description': 'Counterpoint harpsichord, strings, and flute chamber arrangements',
    },
    'classical': {
        'bpm_range': (72, 112),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat C': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Tom':      [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [1,0,1,0, 1,0,0,0, 1,0,1,0, 1,0,1,0],
            },
        ],
        'mix':  {'Kick':0.50,'Clap':0.25,'Hi-Hat C':0.30,'Hi-Hat O':0.25,'Snare':0.30,'Tom':0.68,'Bass':0.74,'Lead':0.84},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.22,'Bass':-0.12,'Lead':0.18},
        'tips': [
            'Give Strings and Grand Piano wide stereo separation and longer hall reverb (0.35-0.45)',
            'Shape phrase dynamics with soft-to-loud velocity arcs across 4-bar phrases',
        ],
        'emoji': '',
        'description': 'Expressive orchestral and grand piano classical writing',
    },
    'blues': {
        'bpm_range': (72, 108),
        'swing': 0.22,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,0,1, 1,0,0,1, 1,0,0,1, 1,0,0,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
                'Bass':     [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.82,'Clap':0.62,'Hi-Hat C':0.64,'Hi-Hat O':0.52,'Snare':0.78,'Tom':0.64,'Bass':0.84,'Lead':0.80},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.22,'Hi-Hat O':-0.22,'Snare':0.0,'Tom':-0.16,'Bass':-0.06,'Lead':0.14},
        'tips': [
            'Use Blues scale (1-b3-4-b5-5-b7) with heavy triplet shuffle (20-25% swing)',
            'Call-and-response phrasing between guitar/organ and vocals defines classic blues',
        ],
        'emoji': '',
        'description': 'Swinging 12-bar blues with walking bass and expressive guitar',
    },
    'soul': {
        'bpm_range': (78, 98),
        'swing': 0.14,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,1,0,0],
                'Lead':     [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,1],
            },
        ],
        'mix':  {'Kick':0.84,'Clap':0.76,'Hi-Hat C':0.60,'Hi-Hat O':0.52,'Snare':0.78,'Tom':0.60,'Bass':0.84,'Lead':0.78},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.16,'Hi-Hat O':-0.16,'Snare':0.0,'Tom':-0.14,'Bass':0.0,'Lead':0.12},
        'tips': [
            'Warm Hammond Organ + Rhodes 7th/9th chords drive vintage soul harmony',
            'Pair Brass section stabs on the off-beat of 4 to lift the chorus',
        ],
        'emoji': '',
        'description': 'Warm vintage soul with organ, brass, and swung pocket drums',
    },
    'funk': {
        'bpm_range': (104, 118),
        'swing': 0.12,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,1, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,1,0],
                'Snare':    [0,0,0,0, 1,0,0,1, 0,1,0,0, 1,0,0,0],
                'Tom':      [0,0,0,1, 0,0,0,0, 0,0,1,0, 0,0,1,0],
                'Bass':     [1,0,1,0, 0,1,1,0, 1,0,0,1, 0,1,0,0],
                'Lead':     [0,0,1,0, 0,0,1,0, 0,0,0,1, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.74,'Hi-Hat C':0.66,'Hi-Hat O':0.58,'Snare':0.84,'Tom':0.68,'Bass':0.90,'Lead':0.76},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.18,'Hi-Hat O':-0.18,'Snare':0.0,'Tom':-0.18,'Bass':0.0,'Lead':0.15},
        'tips': [
            'Emphasize THE ONE — lock Funk Slap Bass and Kick together cleanly on beat 1',
            'Use 16th-note syncopated ghost notes on Snare and Conga for relentless pocket',
        ],
        'emoji': '',
        'description': 'Syncopated 70s funk with slap bass, brass stabs, and pocket drums',
    },
    'disco': {
        'bpm_range': (114, 126),
        'swing': 0.04,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,1,1],
                'Bass':     [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,0,0,1],
            },
        ],
        'mix':  {'Kick':0.90,'Clap':0.78,'Hi-Hat C':0.64,'Hi-Hat O':0.66,'Snare':0.82,'Tom':0.70,'Bass':0.88,'Lead':0.76},
        'pan':  {'Kick':0.0,'Clap':-0.05,'Hi-Hat C':0.22,'Hi-Hat O':-0.22,'Snare':0.0,'Tom':-0.16,'Bass':0.0,'Lead':0.18},
        'tips': [
            'Octave-jumping basslines + off-beat open hi-hat sizzle are classic disco signatures',
            'Layer lush Strings and Brass sweeps across the chorus lift',
        ],
        'emoji': '',
        'description': 'Four-on-the-floor disco with octave bass, open hats, and strings',
    },
    'boom_bap': {
        'bpm_range': (84, 94),
        'swing': 0.14,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
                'Bass':     [1,0,0,1, 0,0,1,0, 0,1,0,0, 0,0,0,0],
                'Lead':     [0,0,1,0, 0,0,0,1, 1,0,0,0, 0,0,1,0],
            },
        ],
        'mix':  {'Kick':0.92,'Clap':0.70,'Hi-Hat C':0.62,'Hi-Hat O':0.52,'Snare':0.86,'Tom':0.60,'Bass':0.88,'Lead':0.72},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.16,'Hi-Hat O':-0.16,'Snare':0.0,'Tom':-0.14,'Bass':0.0,'Lead':0.10},
        'tips': [
            'Dial 12-16% swing and low-pass Rhodes/Piano chops slightly for 90s sampler warmth',
            'Layer Boom Bap Kick with a tight Upright Bass line locked on beats 1 and the "and" of 2',
        ],
        'emoji': '',
        'description': '90s golden-era boom bap with dusty swing, Rhodes, and upright bass',
    },
    'uk_garage': {
        'bpm_range': (130, 136),
        'swing': 0.14,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 1,0,0,0, 0,0,1,0, 1,0,0,0],
                'Tom':      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Bass':     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
                'Lead':     [0,0,0,1, 0,1,0,0, 0,0,0,1, 0,1,0,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.76,'Hi-Hat C':0.68,'Hi-Hat O':0.60,'Snare':0.82,'Tom':0.60,'Bass':0.88,'Lead':0.74},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.20,'Hi-Hat O':-0.20,'Snare':0.0,'Tom':-0.12,'Bass':0.0,'Lead':0.12},
        'tips': [
            'Skip the downbeat on beat 3 for the iconic 2-step bounce',
            'Pair Reese Bass warmth with choppy minor 7th Rhodes chords',
        ],
        'emoji': '',
        'description': 'Skippy 2-step UK garage with swung hats and reese/sub bass',
    },
    'indian': {
        'bpm_range': (92, 114),
        'swing': 0.04,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
                'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
                'Tom':      [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,1,1,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [1,0,1,1, 0,1,0,1, 1,0,1,0, 1,1,0,0],
            },
        ],
        'mix':  {'Kick':0.80,'Clap':0.62,'Hi-Hat C':0.58,'Hi-Hat O':0.48,'Snare':0.68,'Tom':0.80,'Bass':0.76,'Lead':0.82},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.18,'Hi-Hat O':-0.18,'Snare':0.0,'Tom':-0.15,'Bass':0.0,'Lead':0.16},
        'tips': [
            'Use Raga Yaman (bright evening Lydian) or Raga Bhairav (dramatic morning scale) in Piano Roll',
            'Keep Bass anchored as a drone (Sa / root + Pa / 5th) under Sitar & Flute melodies',
        ],
        'emoji': '',
        'description': 'Indian fusion with sitar, flute, raga scales, and tabla-style percussion',
    },
    'cinematic': {
        'bpm_range': (78, 108),
        'swing': 0.0,
        'pattern_sets': [
            {
                'Kick':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Clap':     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Hi-Hat C': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
                'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
                'Snare':    [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,1,0],
                'Tom':      [1,0,0,1, 0,0,1,0, 1,0,0,0, 1,0,1,0],
                'Bass':     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
                'Lead':     [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
            },
        ],
        'mix':  {'Kick':0.88,'Clap':0.40,'Hi-Hat C':0.48,'Hi-Hat O':0.40,'Snare':0.74,'Tom':0.86,'Bass':0.86,'Lead':0.80},
        'pan':  {'Kick':0.0,'Clap':0.0,'Hi-Hat C':0.22,'Hi-Hat O':-0.22,'Snare':0.0,'Tom':-0.20,'Bass':0.0,'Lead':0.20},
        'tips': [
            'Combine Strings, Choir Pad, and Brass stabs with generous hall reverb for wide scale',
            'Use Lydian for wonder/heroic scenes or Harmonic Minor for dramatic tension',
        ],
        'emoji': '',
        'description': 'Wide orchestral film-score hits with strings, choir, brass, and taiko toms',
    },
}

# ─────────────────────────────────────────────────────────────────────────────
# KEYWORD MAPPING
# ─────────────────────────────────────────────────────────────────────────────

GENRE_KEYWORDS: Dict[str, List[str]] = {
    'baroque':     ['baroque', 'harpsichord', 'bach', 'vivaldi', 'counterpoint'],
    'classical':   ['classical', 'orchestral', 'symphony', 'mozart', 'beethoven', 'chamber'],
    'cinematic':   ['cinematic', 'film score', 'trailer', 'soundtrack', 'epic orchestral', 'hans zimmer'],
    'indian':      ['indian', 'sitar', 'raga', 'yaman', 'bhairav', 'bollywood', 'tabla', 'hindustani'],
    'blues':       ['blues', '12-bar', 'shuffle', 'delta'],
    'soul':        ['motown', 'vintage soul', 'aretha', 'stax', 'hammond'],
    'funk':        ['funk', 'slap bass', 'james brown', 'parliament', 'boogie'],
    'disco':       ['disco', 'bee gees', 'studio 54', 'nu-disco', 'nu disco'],
    'boom_bap':    ['boom bap', 'boom-bap', '90s hip hop', 'golden era', 'mpc', 'premier'],
    'uk_garage':   ['uk garage', '2-step', 'speed garage', 'ukg'],
    'drill':       ['drill', 'uk drill', 'ny drill', 'chicago drill', 'dark menacing'],
    'trap':        ['trap', '808', 'metro', 'future', 'gucci', 'zaytoven', 'travis scott', 'hard'],
    'phonk':       ['phonk', 'drift', 'cowbell', 'memphis', 'dark phonk'],
    'synthwave':   ['synthwave', 'retrowave', '80s', 'outrun', 'retro', 'neon', 'kavinsky', 'stranger things', 'vaporwave'],
    'techno':      ['techno', 'acid', 'industrial', 'berlin', 'rave', 'warehouse', 'minimal techno', '303'],
    'dnb':         ['dnb', 'drum and bass', 'drum & bass', 'jungle', 'liquid', 'neurofunk', 'breakbeat', 'reese'],
    'house':       ['house', 'deep house', 'tech house', 'edm', 'club', 'dance', 'four on the floor'],
    'reggaeton':   ['reggaeton', 'dembow', 'latin urbano', 'bad bunny', 'perreo', 'urbano'],
    'afrobeats':   ['afrobeats', 'afro', 'burna', 'amapiano', 'afropop', 'wizkid', 'davido'],
    'lo-fi':       ['lofi', 'lo-fi', 'chill hop', 'study', 'relaxing', 'cozy', 'rainy', 'coffee', 'chill'],
    'hip-hop':     ['hip hop', 'hip-hop', 'rap', 'old school', 'kendrick', 'j dilla'],
    'ambient':     ['ambient', 'meditation', 'drone', 'space', 'atmospheric', 'calm', 'zen', 'sleep'],
    'r&b':         ['r&b', 'rnb', 'neo soul', 'slow jam', 'smooth', 'frank ocean'],
    'pop':         ['pop', 'mainstream', 'catchy', 'radio', 'hit', 'hyper pop', 'hyperpop'],
    'rock':        ['rock', 'indie', 'punk', 'alternative', 'garage rock', 'grunge', 'metal'],
    'jazz':        ['jazz', 'swing', 'bebop', 'smooth jazz', 'fusion', 'bossa nova', 'big band', 'ii-v-i'],
    'uk garage':   ['bassline', 'funky house'],
    'electronic':  ['electronic', 'electro', 'synth pop', 'digital'],
    'latin':       ['latin', 'salsa', 'bachata', 'merengue', 'cumbia', 'bossa'],
    'gospel':      ['gospel', 'church', 'spiritual', 'worship', 'choir', 'praise', 'soulful gospel', 'christian'],
}

# Mood modifiers
MOOD_MODIFIERS: Dict[str, Dict[str, float]] = {
    'dark':        {'velocity_scale': 1.06, 'lead_density': 0.7, 'bass_boost': 1.12},
    'aggressive':  {'velocity_scale': 1.12, 'lead_density': 0.85, 'bass_boost': 1.15},
    'energetic':   {'velocity_scale': 1.08, 'lead_density': 0.9, 'bass_boost': 1.0},
    'chill':       {'velocity_scale': 0.82, 'lead_density': 0.5, 'bass_boost': 0.88},
    'dreamy':      {'velocity_scale': 0.78, 'lead_density': 0.55, 'bass_boost': 0.85},
    'groovy':      {'velocity_scale': 0.96, 'lead_density': 0.75, 'bass_boost': 1.05},
    'melancholic': {'velocity_scale': 0.85, 'lead_density': 0.6, 'bass_boost': 0.88},
    'uplifting':   {'velocity_scale': 1.04, 'lead_density': 0.85, 'bass_boost': 0.95},
    'minimal':     {'velocity_scale': 0.80, 'lead_density': 0.3, 'bass_boost': 0.78},
    'epic':        {'velocity_scale': 1.14, 'lead_density': 0.95, 'bass_boost': 1.12},
    'funky':       {'velocity_scale': 0.98, 'lead_density': 0.82, 'bass_boost': 1.06},
    'atmospheric': {'velocity_scale': 0.75, 'lead_density': 0.4, 'bass_boost': 0.82},
    'sad':         {'velocity_scale': 0.80, 'lead_density': 0.55, 'bass_boost': 0.85},
    'happy':       {'velocity_scale': 1.05, 'lead_density': 0.8, 'bass_boost': 1.0},
    'romantic':    {'velocity_scale': 0.85, 'lead_density': 0.65, 'bass_boost': 0.90},
    'powerful':    {'velocity_scale': 1.10, 'lead_density': 0.9, 'bass_boost': 1.10},
}


# ─────────────────────────────────────────────────────────────────────────────
# CORE ENGINE FUNCTIONS
# ─────────────────────────────────────────────────────────────────────────────

def classify_genre(prompt: str) -> str:
    """Detect genre from prompt keywords using whole-word weighted scoring."""
    p = prompt.lower()
    best_genre = 'hip-hop'
    best_score = 0

    for genre, keywords in GENRE_KEYWORDS.items():
        score = 0
        for kw in keywords:
            pat = r'(?:^|[^a-z0-9])' + re.escape(kw) + r'(?:$|[^a-z0-9])'
            if re.search(pat, p):
                score += 2 if len(kw) >= 6 else 1
        if score > best_score:
            best_score = score
            best_genre = genre

    return best_genre


def detect_mood(prompt: str) -> Optional[str]:
    """Detect mood from prompt with synonym expansion."""
    p = prompt.lower()

    # Direct match
    for mood in MOOD_MODIFIERS:
        if mood in p:
            return mood

    # Synonym map
    synonyms = {
        'sad': ['sad', 'sorrowful', 'depressing', 'mournful', 'somber'],
        'happy': ['happy', 'joyful', 'bright', 'cheerful', 'upbeat'],
        'dark': ['dark', 'sinister', 'evil', 'menacing', 'shadowy'],
        'aggressive': ['aggressive', 'violent', 'intense', 'angry', 'hard'],
        'chill': ['chill', 'relaxed', 'calm', 'easy', 'mellow', 'lazy'],
        'dreamy': ['dreamy', 'floating', 'hazy', 'soft', 'ethereal'],
        'epic': ['epic', 'cinematic', 'grand', 'massive', 'huge', 'big'],
        'groovy': ['groovy', 'funky', 'bouncy', 'feel-good', 'swagger'],
        'romantic': ['romantic', 'love', 'sensual', 'intimate'],
    }
    for mood, syns in synonyms.items():
        if any(s in p for s in syns):
            return mood

    return None


def detect_bpm(prompt: str, genre_range: Tuple[int, int]) -> int:
    """Extract explicit BPM or compute genre-appropriate random BPM."""
    bpm_match = re.search(r'(\d{2,3})\s*(?:bpm|tempo|beats)', prompt.lower())
    if bpm_match:
        explicit = int(bpm_match.group(1))
        if 40 <= explicit <= 220:
            return explicit

    # Random within genre range for variety
    return random.randint(genre_range[0], genre_range[1])


def detect_action(prompt: str) -> str:
    """Detect if the user wants beat, mix, variation, or full production."""
    p = prompt.lower()

    if any(kw in p for kw in ['mix', 'master', 'level', 'volume', 'pan', 'balance', 'eq', 'mixing']):
        return 'mix'
    if any(kw in p for kw in ['variation', 'modify', 'change', 'tweak', 'alter', 'different', 'again']):
        return 'variation'
    if any(kw in p for kw in ['just drum', 'only drum', 'beat only', 'just the beat', 'pattern only']):
        return 'beat'

    return 'full'


def humanize_velocities(
    steps: List[int],
    genre: str,
    channel: str,
    mood_mod: Optional[Dict] = None,
    swing_amount: float = 0.0,
) -> List[float]:
    """
    Generate realistic humanized velocity values.
    - Downbeats accented
    - Off-beats lighter
    - Mood scaling applied
    - Ghost notes for snare/clap
    """
    velocities = []
    vel_scale = mood_mod.get('velocity_scale', 1.0) if mood_mod else 1.0
    is_snare = channel in ('Snare', 'Clap')

    for idx, step in enumerate(steps):
        if not step:
            # Occasional ghost note on snare/clap (velocity 0.15-0.25)
            if is_snare and random.random() < 0.08:
                velocities.append(round(random.uniform(0.15, 0.25), 2))
            else:
                velocities.append(0.0)
            continue

        beat_pos = idx % 4
        is_downbeat = (beat_pos == 0)
        is_backbeat = (beat_pos == 2)

        if is_downbeat:
            base = random.uniform(0.88, 0.98)
        elif is_backbeat:
            base = random.uniform(0.78, 0.90)
        else:
            base = random.uniform(0.60, 0.80)

        # Channel-specific boosting
        if channel == 'Kick' and is_downbeat:
            base = min(1.0, base + 0.05)
        if channel in ('Snare', 'Clap') and is_backbeat:
            base = min(1.0, base + 0.04)
        if channel in ('Hi-Hat C', 'Hi-Hat O'):
            base *= 0.92  # Slightly quieter hi-hats

        vel = base * vel_scale
        vel = max(0.20, min(1.0, round(vel, 2)))
        velocities.append(vel)

    return velocities


def apply_mood_to_pattern(
    pattern: Dict[str, List[int]],
    mood_mod: Optional[Dict],
    channel_list: List[str],
) -> Dict[str, List[int]]:
    """Apply mood-based density adjustments to pattern."""
    if not mood_mod:
        return pattern

    result = dict(pattern)
    lead_density = mood_mod.get('lead_density', 0.7)

    # Reduce lead density for minimal/dreamy moods
    if lead_density < 0.6:
        lead = list(result.get('Lead', [0]*16))
        for i in range(len(lead)):
            if lead[i] == 1 and random.random() > lead_density:
                lead[i] = 0
        result['Lead'] = lead

    return result


def apply_variation(base_pattern: List[int], intensity: float = 0.12) -> List[int]:
    """Apply subtle random variation to a pattern for uniqueness."""
    result = list(base_pattern)
    for i in range(len(result)):
        if random.random() < intensity:
            result[i] = 1 - result[i]
    return result


GENRE_ROOTS = {
    'baroque': 45, 'classical': 48, 'blues': 40, 'soul': 41, 'funk': 40,
    'disco': 45, 'boom_bap': 38, 'uk_garage': 41, 'indian': 38, 'cinematic': 38,
    'trap': 38, 'drill': 38, 'hip-hop': 36, 'lo-fi': 41, 'house': 45,
    'techno': 40, 'synthwave': 45, 'phonk': 42, 'afrobeats': 43,
    'reggaeton': 43, 'ambient': 36, 'r&b': 41, 'pop': 48, 'jazz': 41,
    'dnb': 41, 'gospel': 41, 'latin': 43,
}

GENRE_PROGRESSIONS = {
    'baroque':   [[0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7]],
    'classical': [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
    'blues':     [[0, 4, 7, 10], [0, 4, 7, 10], [5, 9, 12, 15], [7, 11, 14, 17]],
    'soul':      [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 10, 14, 17]],
    'funk':      [[0, 3, 7, 10], [5, 9, 12, 15], [0, 3, 7, 10], [7, 10, 14, 17]],
    'disco':     [[0, 4, 7, 11], [5, 9, 12, 16], [7, 11, 14, 17], [5, 9, 12, 16]],
    'boom_bap':  [[2, 5, 9, 12], [7, 10, 14, 17], [0, 3, 7, 10], [9, 12, 16, 19]],
    'uk_garage': [[0, 3, 7, 10], [-2, 2, 5, 9], [-4, 0, 3, 7], [5, 8, 12, 15]],
    'indian':    [[0, 4, 7], [2, 6, 9], [0, 4, 7], [7, 11, 14]],
    'cinematic': [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
    'jazz':      [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [-3, 0, 4, 7]],
    'dnb':       [[0, 3, 7], [5, 8, 12], [-4, 0, 3], [-2, 2, 5]],
    'gospel':    [[0, 4, 7, 11], [5, 9, 12, 16], [7, 11, 14, 17], [9, 12, 16, 19]],
    'trap':      [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]],
    'drill':     [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-1, 2, 7]],
    'hip-hop':   [[0, 3, 7, 10], [5, 8, 12, 15], [7, 10, 14, 17], [0, 3, 7, 10]],
    'lo-fi':     [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [-3, 0, 4, 7]],
    'r&b':       [[2, 5, 9, 12, 16], [7, 10, 14, 17], [0, 4, 7, 11, 14], [5, 9, 12, 16]],
    'house':     [[0, 3, 7, 10], [7, 10, 14, 17], [-3, 1, 4, 8], [5, 8, 12, 15]],
    'synthwave': [[-3, 0, 4], [5, 9, 12], [0, 4, 7], [7, 11, 14]],
    'afrobeats': [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]],
    'phonk':     [[0, 3, 7], [1, 4, 8], [0, 3, 7], [-3, 0, 4]],
    'ambient':   [[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [7, 11, 14, 17]],
}

GENRE_INSTRUMENTS = {
    'baroque':   {'Bass': 'upright',   'Keys': 'harpsichord', 'Lead': 'flute'},
    'classical': {'Bass': 'upright',   'Keys': 'strings',     'Lead': 'grand_piano'},
    'jazz':      {'Bass': 'upright',   'Keys': 'grand_piano', 'Lead': 'brass'},
    'blues':     {'Bass': 'upright',   'Keys': 'organ',       'Lead': 'guitar'},
    'soul':      {'Bass': 'funk_bass', 'Keys': 'organ',       'Lead': 'brass'},
    'gospel':    {'Bass': 'upright',   'Keys': 'organ',       'Lead': 'choir'},
    'funk':      {'Bass': 'funk_bass', 'Keys': 'organ',       'Lead': 'brass'},
    'disco':     {'Bass': 'funk_bass', 'Keys': 'strings',     'Lead': 'brass'},
    'boom_bap':  {'Bass': 'upright',   'Keys': 'rhodes',      'Lead': 'piano'},
    'uk_garage': {'Bass': 'reese',     'Keys': 'rhodes',      'Lead': 'pluck'},
    'dnb':       {'Bass': 'reese',     'Keys': 'pad',         'Lead': 'pluck'},
    'indian':    {'Bass': '808',       'Keys': 'pad',         'Lead': 'sitar'},
    'cinematic': {'Bass': 'reese',     'Keys': 'strings',     'Lead': 'brass'},
    'reggaeton': {'Bass': '808',       'Keys': 'guitar',      'Lead': 'marimba'},
    'trap':      {'Bass': '808',       'Keys': 'rhodes',      'Lead': 'pluck'},
    'drill':     {'Bass': '808',       'Keys': 'strings',     'Lead': 'piano'},
    'lo-fi':     {'Bass': 'upright',   'Keys': 'piano',       'Lead': 'guitar'},
    'r&b':       {'Bass': '808',       'Keys': 'rhodes',      'Lead': 'bell'},
    'house':     {'Bass': 'acid',      'Keys': 'organ',       'Lead': 'supersaw'},
    'techno':    {'Bass': 'acid',      'Keys': 'pad',         'Lead': 'retro_lead'},
    'synthwave': {'Bass': 'acid',      'Keys': 'pad',         'Lead': 'retro_lead'},
    'afrobeats': {'Bass': '808',       'Keys': 'guitar',      'Lead': 'marimba'},
    'phonk':     {'Bass': '808',       'Keys': 'pad',         'Lead': 'cowbell'},
    'ambient':   {'Bass': 'reese',     'Keys': 'choir',       'Lead': 'flute'},
}


def generate_chord_progression_notes(genre: str, steps: List[int], mood: Optional[str] = None) -> List[Dict[str, Any]]:
    """Build harmonically rich Keys/Chords MIDI events synchronized to the beat bars."""
    base_root = GENRE_ROOTS.get(genre, 38) + 24  # Register around C4-F4
    prog = GENRE_PROGRESSIONS.get(genre, GENRE_PROGRESSIONS['hip-hop'])
    notes: List[Dict[str, Any]] = []
    vel_scale = 0.72 if mood in ('chill', 'dreamy', 'lofi') else 0.78

    for step, active in enumerate(steps):
        if not active:
            continue
        bar_idx = min(3, step // 4)
        voicing = prog[bar_idx % len(prog)]
        dur = 6 if genre in ('lo-fi', 'r&b', 'ambient') else (3 if genre in ('house', 'afrobeats') else 4)
        for j, interval in enumerate(voicing):
            notes.append({
                'step': step,
                'midi': max(45, min(82, base_root + interval)),
                'length': dur,
                'velocity': round(max(0.45, vel_scale - j * 0.04), 2),
            })
    return notes


def generate_melodic_notes(
    ch_name: str,
    steps: List[int],
    genre: str,
    mood: Optional[str] = None,
    temperature: float = 1.15,
    top_p: float = 0.90,
    repetition_penalty: float = 1.35
) -> List[Dict[str, Any]]:
    """Generate harmonically aligned Bass (808), Keys (Chords), and Call-and-Response Lead MIDI notes."""
    notes = []
    if ch_name == 'Keys':
        return generate_chord_progression_notes(genre, steps, mood)
    if ch_name not in ('Bass', 'Lead'):
        return notes

    base_root = GENRE_ROOTS.get(genre, 38)
    prog = GENRE_PROGRESSIONS.get(genre, GENRE_PROGRESSIONS['hip-hop'])
    chord_roots = [base_root + ch[0] for ch in prog]
    recent_pitches: List[int] = []

    if ch_name == 'Bass':
        for step, active in enumerate(steps):
            if not active:
                continue
            bar_idx = min(3, step // 4)
            chord_root = chord_roots[bar_idx]
            is_glide_step = step in (6, 10, 14, 15) and genre in ('trap', 'drill', 'phonk', 'r&b')
            candidates = [chord_root, chord_root + 12, chord_root + 7, chord_root + 10]
            scores = [4.0, 2.2, 1.8, 1.0]
            if is_glide_step:
                scores[1] += 2.8
            elif step % 4 == 0:
                scores[0] += 3.0  # Strong root anchor on downbeats

            for idx, cand in enumerate(candidates):
                if cand in recent_pitches[-2:]:
                    scores[idx] /= repetition_penalty

            exp_scores = [math.exp(s / max(0.1, temperature)) for s in scores]
            probs = [e / sum(exp_scores) for e in exp_scores]
            cum_p = 0.0
            valid_cands = []
            for c_val, p_val in sorted(zip(candidates, probs), key=lambda x: x[1], reverse=True):
                valid_cands.append(c_val)
                cum_p += p_val
                if cum_p >= top_p:
                    break
            chosen_pitch = random.choice(valid_cands) if valid_cands else candidates[0]
            recent_pitches.append(chosen_pitch)

            notes.append({
                'step': step,
                'midi': max(28, min(58, chosen_pitch)),
                'length': 3 if (step % 4 == 0) else 1,
                'slide': is_glide_step and chosen_pitch > chord_root,
                'velocity': round(min(1.0, (0.92 if step % 4 == 0 else 0.80) * (0.92 + random.random() * 0.12)), 2)
            })
    elif ch_name == 'Lead':
        lead_res = generate_max_melody(
            key=NOTES[(GENRE_ROOTS.get(genre, 38) - 36) % 12],
            scale=GENRE_SCALES.get(genre, ['minor'])[0],
            style=genre,
            contour='call_response',
            mode='melody',
            steps_count=max(16, len(steps)),
            density=0.65,
            temperature=temperature,
            chord_notes=generate_chord_progression_notes(genre, [1 if i % 4 == 0 else 0 for i in range(max(16, len(steps)))], mood),
        )
        return lead_res.get('notes', [])
    return notes


_STYLE_RHYTHMS = {
    'baroque':   [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14],
    'classical': [0, 2, 4, 7, 8, 10, 12, 14],
    'jazz':      [0, 3, 5, 7, 10, 13, 15],
    'blues':     [0, 3, 6, 7, 10, 13],
    'soul':      [0, 2, 5, 8, 11, 14],
    'funk':      [0, 2, 3, 6, 7, 10, 12, 14, 15],
    'disco':     [0, 2, 4, 6, 8, 10, 12, 14],
    'boom_bap':  [0, 3, 6, 8, 10, 13],
    'uk_garage': [0, 3, 5, 7, 11, 13, 15],
    'indian':    [0, 2, 3, 5, 7, 8, 10, 12, 14],
    'cinematic': [0, 4, 8, 12],
    'dnb':       [0, 2, 6, 9, 11, 14],
    'phonk':     [0, 3, 6, 8, 10, 12, 14],
    'reggaeton': [0, 3, 6, 8, 11, 14],
    'trap':      [0, 2, 3, 6, 8, 10, 11, 14],
    'drill':     [0, 3, 6, 7, 10, 12, 14, 15],
    'lo-fi':     [0, 3, 5, 8, 11, 13],
    'r&b':       [0, 1, 3, 6, 8, 11, 12, 14],
    'house':     [0, 2, 4, 6, 8, 10, 12, 14],
    'synthwave': [0, 2, 4, 6, 8, 10, 12, 14],
    'afrobeats': [0, 3, 4, 7, 8, 10, 13, 14],
    'hip-hop':   [0, 3, 6, 8, 10, 13, 14],
    'pop':       [0, 2, 4, 7, 8, 10, 12, 15],
}

_CONTOUR_MOTIFS = {
    'call_response': [[0, 2, 4, 3,  2, 1, 2, 0],  [0, 4, 3, 5,  4, 2, 1, 0]],
    'arch':          [[0, 1, 2, 4,  5, 4, 2, 1],  [0, 2, 3, 5,  6, 4, 2, 0]],
    'hook':          [[0, 0, 4, 2,  0, 5, 4, 2],  [4, 4, 2, 0,  4, 5, 3, 0]],
    'arp':           [[0, 2, 4, 7,  4, 2, 0, 4],  [0, 2, 4, 6,  7, 4, 2, 0]],
    'counter':       [[4, 3, 2, 4,  5, 4, 2, 1],  [2, 4, 5, 3,  2, 0, 1, 2]],
}


def generate_max_melody(
    key: str = 'C',
    scale: str = 'minor',
    style: str = 'trap',
    contour: str = 'call_response',
    mode: str = 'melody',
    steps_count: int = 16,
    density: float = 0.65,
    temperature: float = 1.0,
    chord_notes: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Max AI Composer: Generates coherent musical motifs (A - A' - B - Cadence),
    harmonized 7th/9th chord progressions, or chord-locked basslines.
    """
    key_norm = key.strip().upper()
    root_pc = NOTES.index(key_norm) if key_norm in NOTES else 0
    scale_key = scale if scale in SCALES else 'minor'
    intervals = SCALES[scale_key]
    steps_count = max(16, min(64, int(steps_count or 16)))

    def deg_to_midi(base_oct: int, deg: int) -> int:
        n = len(intervals)
        oct_shift = deg // n
        idx = deg % n
        return base_oct + root_pc + intervals[idx] + oct_shift * 12

    # Derive 4-beat chord roots from existing Piano Roll Keys if supplied
    bar_chords: List[List[int]] = []
    chord_prog_degrees = CHORD_PROGRESSIONS.get(style, CHORD_PROGRESSIONS['default'])[0]
    for b in range(4):
        if chord_notes:
            win_start, win_end = b * 4, (b + 1) * 4
            matches = sorted({int(n['midi']) % 12 for n in chord_notes if win_start <= float(n.get('step', 0)) < win_end})
            if matches:
                bar_chords.append(matches)
                continue
        root_deg = chord_prog_degrees[b % len(chord_prog_degrees)] - 1
        chord_pcs = [(deg_to_midi(0, root_deg + off)) % 12 for off in (0, 2, 4, 6)]
        bar_chords.append(chord_pcs)

    if mode == 'chords':
        out_notes = []
        chord_dur = 6 if style in ('lo-fi', 'r&b', 'ambient') else 4
        for step in range(0, steps_count, 4):
            chord_deg = chord_prog_degrees[(step // 4) % len(chord_prog_degrees)] - 1
            offsets = (0, 2, 4, 6) if style in ('lo-fi', 'r&b', 'jazz', 'house') else (0, 2, 4)
            for j, off in enumerate(offsets):
                midi_val = deg_to_midi(48, chord_deg + off)
                # Keep comfortable piano/pad voicing C3-G5
                while midi_val > 76:
                    midi_val -= 12
                while midi_val < 48:
                    midi_val += 12
                out_notes.append({
                    'step': step,
                    'midi': midi_val,
                    'length': chord_dur if step + chord_dur <= steps_count else max(1, steps_count - step),
                    'velocity': round(0.76 - j * 0.04, 2),
                })
        return {'notes': out_notes, 'key': NOTES[root_pc], 'scale': scale_key, 'mode': 'chords'}

    if mode == 'bass':
        out_notes = []
        rhythm_base = [0, 3, 6, 8, 10, 14] if style in ('trap', 'drill', 'r&b') else [0, 2, 6, 8, 12, 14]
        for bar_offset in range(0, steps_count, 16):
            for idx, rel in enumerate(rhythm_base):
                step = bar_offset + rel
                if step >= steps_count:
                    continue
                chord_pcs = bar_chords[(step // 4) % len(bar_chords)]
                bass_pc = chord_pcs[0]
                midi_val = 36 + bass_pc
                is_slide = (rel in (6, 14)) and style in ('trap', 'drill', 'r&b') and random.random() < 0.65
                if is_slide:
                    midi_val += 12
                elif idx % 3 == 2 and len(chord_pcs) > 2:
                    midi_val = 36 + chord_pcs[min(2, len(chord_pcs) - 1)]
                out_notes.append({
                    'step': step,
                    'midi': max(28, min(58, midi_val)),
                    'length': 2 if rel % 4 == 0 else 1,
                    'slide': is_slide,
                    'velocity': round(0.92 if rel % 4 == 0 else 0.78, 2),
                })
        return {'notes': out_notes, 'key': NOTES[root_pc], 'scale': scale_key, 'mode': 'bass'}

    # Lead / Counter-melody: A - A' - B - Cadence form
    base_rhythm = list(_STYLE_RHYTHMS.get(style, _STYLE_RHYTHMS['trap']))
    if density < 0.45:
        base_rhythm = [s for i, s in enumerate(base_rhythm) if i % 2 == 0 or s % 4 == 0]
    elif density > 0.8 and contour == 'arp':
        base_rhythm = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
    elif density > 0.78:
        extra = [s for s in (1, 5, 9, 13) if s not in base_rhythm]
        base_rhythm = sorted(base_rhythm + extra[:2])

    motif_pool = _CONTOUR_MOTIFS.get(contour, _CONTOUR_MOTIFS['call_response'])
    motif = list(random.choice(motif_pool))
    octave_base = 60 if contour == 'counter' else 72

    out_notes = []
    bars = max(1, steps_count // 16)
    for b_idx in range(bars):
        bar_shift = 0 if b_idx in (0, 2) else (1 if b_idx == 1 else -1)
        for i, rel_step in enumerate(base_rhythm):
            step = b_idx * 16 + rel_step
            if step >= steps_count:
                continue
            deg = motif[i % len(motif)] + bar_shift
            # Add expressive variation proportional to temperature
            if i > 0 and random.random() < max(0.05, min(0.45, (temperature - 0.6) * 0.35)):
                deg += random.choice([-1, 1, 2])
            candidate_midi = deg_to_midi(octave_base, deg)
            # Snap strong beat notes toward active chord tone when harmonious
            chord_pcs = bar_chords[(step // 4) % len(bar_chords)]
            if rel_step % 4 == 0 and (candidate_midi % 12) not in chord_pcs:
                target_pc = random.choice(chord_pcs[:3]) if chord_pcs else candidate_midi % 12
                nearest = min(
                    range(octave_base - 5, octave_base + 19),
                    key=lambda m: (abs(m - candidate_midi) + (0 if m % 12 == target_pc else 50)),
                )
                if nearest % 12 == target_pc:
                    candidate_midi = nearest

            candidate_midi = max(55, min(88, candidate_midi))
            next_step = base_rhythm[i + 1] if i + 1 < len(base_rhythm) else 16
            gap = max(1, next_step - rel_step)
            note_len = 2 if (rel_step % 8 == 0 and gap >= 2) or (i == len(base_rhythm) - 1 and gap >= 2) else (0.5 if gap == 1 and contour == 'arp' else 1)
            vel = 0.88 if rel_step % 4 == 0 else (0.78 if rel_step % 2 == 0 else 0.68)
            vel = round(max(0.45, min(0.98, vel + random.uniform(-0.05, 0.05))), 2)
            out_notes.append({'step': step, 'midi': candidate_midi, 'length': note_len, 'velocity': vel})

    return {
        'notes': out_notes,
        'key': NOTES[root_pc],
        'scale': scale_key,
        'style': style,
        'contour': contour,
        'mode': mode,
    }


def generate_beat_response(
    prompt: str,
    current_state: Optional[Dict] = None,
    temperature: float = 1.15,
    top_p: float = 0.90,
    repetition_penalty: float = 1.35,
    rhythmic_density: Optional[float] = None,
    bpm_override: Optional[int] = None,
    genre_override: Optional[str] = None,
) -> Dict:
    """
    Main entry point: Generate an expressive, non-repetitive AI music production response.
    Explicit Conditioning:
      - genre: Selected genre (or classified from prompt)
      - bpm: Desired tempo (or detected from prompt/genre range)
      - rhythmic_density: 0.0 (sparse) to 1.0 (dense)
    Generational Settings:
      - temperature: Logit scaling (T=1.15 default for high musical variety)
      - top_p: Nucleus cutoff (0.90)
      - repetition_penalty: Repetition suppression (1.35)
    """
    genre = genre_override if genre_override else classify_genre(prompt)
    genre_data = GENRE_DB.get(genre, GENRE_DB['hip-hop'])
    mood = detect_mood(prompt)
    mood_mod = MOOD_MODIFIERS.get(mood) if mood else None
    bpm = bpm_override if (bpm_override and 40 <= bpm_override <= 240) else detect_bpm(prompt, genre_data['bpm_range'])
    action = detect_action(prompt)
    swing = genre_data.get('swing', 0.05)

    # Rhythmic density detection if not passed
    if rhythmic_density is None:
        p_lower = prompt.lower()
        if any(w in p_lower for w in ['sparse', 'minimal', 'chill', 'slow', 'space', 'simple']):
            rhythmic_density = 0.25
        elif any(w in p_lower for w in ['dense', 'busy', 'fast', 'intense', 'complex', 'rolls', 'chops', 'crazy']):
            rhythmic_density = 0.85
        elif any(w in p_lower for w in ['moderate', 'medium', 'groove', 'bounce']):
            rhythmic_density = 0.55
        else:
            rhythmic_density = 0.50

    result: Dict[str, Any] = {}

    # ── Beat Generation ──────────────────────────────────────────────────────
    if action in ('full', 'beat'):
        pattern_sets = genre_data['pattern_sets']

        # Score candidate pattern sets by proximity to target density
        target_hits = int(round(10 + rhythmic_density * 22))
        pat_scores = []
        for p in pattern_sets:
            h = sum(sum(p.get(c, [0]*16)) for c in CHANNELS if c not in ('Bass', 'Lead'))
            pat_scores.append(10.0 / (1.0 + abs(h - target_hits)))

        # Nucleus sampling with temperature & repetition penalty
        try:
            from backend.pattern_learner import sample_with_temperature_top_p_penalty as _sample_top_p
        except ImportError:
            try:
                from pattern_learner import sample_with_temperature_top_p_penalty as _sample_top_p
            except ImportError:
                _sample_top_p = None

        if _sample_top_p is not None:
            selected_idx = _sample_top_p(pat_scores, temperature=temperature, top_p=top_p, repetition_penalty=repetition_penalty)
            base_pattern = dict(pattern_sets[selected_idx])
        else:
            base_pattern = dict(random.choice(pattern_sets))

        # Apply mood density modifiers
        base_pattern = apply_mood_to_pattern(base_pattern, mood_mod, CHANNELS)

        # ── Blend with real Groove MIDI data with explicit conditioning ────────
        if _get_real_pattern is not None and _is_trained():
            base_pattern = _get_real_pattern(
                genre=genre,
                rule_based_pattern=base_pattern,
                use_real=True,
                blend=0.60,
                temperature=temperature,
                top_p=top_p,
                repetition_penalty=repetition_penalty,
                rhythmic_density=rhythmic_density,
            )
        # ─────────────────────────────────────────────────────────────────────

        inst_map = GENRE_INSTRUMENTS.get(genre, {'Bass': '808', 'Keys': 'rhodes', 'Lead': 'supersaw'})
        keys_steps = [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0] if genre in ('lo-fi', 'r&b', 'house', 'afrobeats') else [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0]

        channels = []
        for ch_name in CHANNELS:
            base_steps = list(base_pattern.get(ch_name, [0] * 16))

            # Apply subtle variation for uniqueness
            intensity = 0.04 if ch_name in ('Kick', 'Snare', 'Clap') else 0.10
            steps = apply_variation(base_steps, intensity=intensity)

            velocities = humanize_velocities(steps, genre, ch_name, mood_mod, swing)
            ch_notes = generate_melodic_notes(
                ch_name, steps, genre, mood,
                temperature=temperature, top_p=top_p, repetition_penalty=repetition_penalty
            )
            if ch_name == 'Lead' and ch_notes:
                steps = [0] * len(steps)
                velocities = [0.0] * len(steps)
                for n in ch_notes:
                    st = int(n['step'])
                    if 0 <= st < len(steps):
                        steps[st] = 1
                        velocities[st] = n.get('velocity', 0.8)

            ch_payload = {
                'name': ch_name,
                'steps': steps,
                'velocity': velocities,
                'notes': ch_notes,
            }
            if ch_name in inst_map:
                ch_payload['instrument'] = inst_map[ch_name]
            channels.append(ch_payload)

        # Add theory-synced Keys / Chords layer
        keys_vel = humanize_velocities(keys_steps, genre, 'Keys', mood_mod, swing)
        keys_notes = generate_melodic_notes('Keys', keys_steps, genre, mood, temperature=temperature, top_p=top_p, repetition_penalty=repetition_penalty)
        channels.append({
            'name': 'Keys',
            'instrument': inst_map.get('Keys', 'rhodes'),
            'steps': keys_steps,
            'velocity': keys_vel,
            'notes': keys_notes,
        })

        result['beat'] = {
            'bpm': bpm,
            'genre': genre,
            'swing': swing,
            'rhythmic_density': rhythmic_density,
            'generational_settings': {
                'temperature': temperature,
                'top_p': top_p,
                'repetition_penalty': repetition_penalty,
            },
            'channels': channels,
        }

    # ── Mix Generation ────────────────────────────────────────────────────────
    if action in ('full', 'mix'):
        mix_vols = dict(genre_data['mix'])
        mix_pans = dict(genre_data['pan'])
        mix_vols['Keys'] = 0.74
        mix_pans['Keys'] = -0.14

        # Apply mood-based mix adjustments
        if mood_mod:
            bass_boost = mood_mod.get('bass_boost', 1.0)
            mix_vols['Bass'] = round(min(1.0, mix_vols['Bass'] * bass_boost), 2)
            if mood in ('dark', 'aggressive', 'powerful'):
                mix_vols['Kick'] = round(min(1.0, mix_vols['Kick'] * 1.05), 2)
                mix_vols['Lead'] = round(max(0.4, mix_vols['Lead'] * 0.90), 2)
            if mood in ('dreamy', 'atmospheric', 'ambient'):
                for ch in ('Kick', 'Snare', 'Clap', 'Tom'):
                    mix_vols[ch] = round(max(0.3, mix_vols[ch] * 0.85), 2)

        mix_channels = []
        for ch_name in list(CHANNELS) + ['Keys']:
            vol = mix_vols.get(ch_name, 0.72)
            vol_jitter = random.uniform(-0.02, 0.02)
            rev_amt = 0.28 if ch_name in ('Keys', 'Lead') else (0.14 if ch_name in ('Clap', 'Snare') else 0.0)
            dly_amt = 0.18 if ch_name == 'Lead' else (0.08 if ch_name == 'Keys' else 0.0)
            if mood in ('dreamy', 'atmospheric', 'ambient', 'chill'):
                rev_amt = min(0.65, rev_amt + 0.14)
            mix_channels.append({
                'name': ch_name,
                'volume': round(max(0.1, min(1.0, vol + vol_jitter)), 2),
                'pan': round(mix_pans.get(ch_name, 0.0), 2),
                'reverbSend': round(rev_amt, 2),
                'delaySend': round(dly_amt, 2),
                'muted': False,
            })

        result['mix'] = {
            'master_volume': 0.90,
            'channels': mix_channels,
        }

    # ── Variation Mode ────────────────────────────────────────────────────────
    if action == 'variation':
        # Use current state if available, otherwise generate fresh
        if current_state and 'channels' in current_state:
            channels = []
            for ch_name in CHANNELS:
                existing = [0] * 16
                for ch in current_state['channels']:
                    if ch.get('name') == ch_name:
                        existing = ch.get('steps', [0] * 16)
                        break

                steps = apply_variation(existing, intensity=0.20)
                velocities = humanize_velocities(steps, genre, ch_name, mood_mod, swing)
                ch_notes = generate_melodic_notes(ch_name, steps, genre, mood)
                channels.append({'name': ch_name, 'steps': steps, 'velocity': velocities, 'notes': ch_notes})

            result['beat'] = {
                'bpm': current_state.get('bpm', bpm),
                'channels': channels,
            }
        else:
            # No state — generate fresh variation
            pattern_sets = genre_data['pattern_sets']
            base_pattern = dict(random.choice(pattern_sets))
            channels = []
            for ch_name in CHANNELS:
                steps = apply_variation(
                    list(base_pattern.get(ch_name, [0] * 16)), intensity=0.22
                )
                velocities = humanize_velocities(steps, genre, ch_name, mood_mod, swing)
                ch_notes = generate_melodic_notes(ch_name, steps, genre, mood)
                channels.append({'name': ch_name, 'steps': steps, 'velocity': velocities, 'notes': ch_notes})

            result['beat'] = {'bpm': bpm, 'channels': channels}

    # ── Conversational Message — human, context-aware producer voice ──────────
    genre_title = genre.title()
    mood_str    = (mood or '').lower()

    # Mood-specific opener phrases
    mood_openers = {
        'dark':        ["Went dark on this one ", "Kept it sinister and heavy", "Dark energy locked in"],
        'aggressive':  ["Hit hard with this one ", "Turned up the aggression", "Maximum energy activated"],
        'energetic':   ["Full energy! Let's go ", "High-octane vibes loaded", "This one's got serious drive"],
        'chill':       ["Kept it smooth and easy ", "Laid-back vibes, exactly how you wanted", "Nice and chill"],
        'dreamy':      ["Floaty and atmospheric", "Dreamy atmosphere locked in", "Soft and hazy, just right"],
        'groovy':      ["Got the groove locked in ", "Funky and bouncy — this slaps", "That groove is infectious"],
        'melancholic': ["Emotional and introspective ", "Something about this feels real", "Melancholic but beautiful"],
        'uplifting':   ["Uplifting and positive ", "This one's going to make people smile", "Pure positive energy"],
        'minimal':     ["Less is more — kept it stripped back", "Minimal yet cohesive", "Space is the groove here"],
        'epic':        ["EPIC. Full cinematic energy ", "This hits different — massive", "Went full cinematic on this"],
        'funky':       ["Oh this is FUNKY ", "Funky groove secured", "That bass line is everything"],
        'atmospheric': ["Wide and atmospheric ", "Beautiful atmosphere created", "Feels like a whole world"],
    }

    # Genre-specific flavor phrases
    genre_flavor = {
        'trap':       ["Those 808s are gonna shake the walls.", "Classic trap infrastructure — ready to layer vocals.", "Metro would approve."],
        'drill':      ["That sliding bass will cut through anything.", "Dark and menacing — exactly what drill is about.", "UK energy in the grid."],
        'hip-hop':    ["Boom bap foundation is solid.", "This groove has real character.", "Head-nodding energy in every step."],
        'lo-fi':      ["Perfect for a late-night session.", "That swing feels natural and human.", "Vinyl warmth is built in — just vibe."],
        'house':      ["That four-on-the-floor is gonna move the floor.", "Soulful and driving at the same time.", "Club-ready from bar one."],
        'techno':     ["Industrial and relentless — just how techno should be.", "That kick is going to flatten a warehouse.", "Mechanical precision locked in."],
        'drum & bass':["Fast and rolling — that's the DnB feel.", "Those breaks are going to tear it up.", "Liquid or neuro — this works both ways."],
        'reggaeton':  ["That dembow rhythm is infectious.", "Pure Latin energy in the pattern.", "The hips don't lie with this groove."],
        'afrobeats':  ["Polyrhythmic and alive — pure afrobeats DNA.", "That high-life energy is in the groove.", "This pattern wants to make you move."],
        'synthwave':  ["Neon-soaked and retro-futuristic ", "Kavinsky would nod at this.", "80s nostalgia dialed in perfectly."],
        'phonk':      ["Memphis DNA in every hit.", "That cowbell energy is pure phonk.", "Dark, gritty, and hard — exactly right."],
        'ambient':    ["Spacious and breathing — let the sound live.", "Perfect for focus or meditation.", "Atmosphere over density — beautiful."],
        'r&b':        ["Smooth and soulful — the groove has feeling.", "Neo-soul textures built in.", "This wants to slow dance."],
        'pop':        ["Radio-ready from the jump.", "Catchy, clear, and professional.", "Hook potential is high with this pattern."],
        'rock':       ["Power and grit — classic rock DNA.", "Those drums want to be played loud.", "Toms are gonna hit hard in the fills."],
        'jazz':       ["Swinging and conversational — jazz at its core.", "That swing feels like a real drummer.", "Complex but accessible — beautiful."],
        'uk garage':  ["That 2-step is skippy and infectious.", "Classic UK garage skeleton ready to build on.", "Vocal chops are going to go crazy on this."],
        'electronic': ["Driving and energetic — EDM foundation solid.", "Filter sweeps are going to transform this.", "Drop potential is massive."],
        'latin':      ["The clave rhythm anchors everything perfectly.", "Latin fire in every hit.", "This makes you want to dance."],
        'gospel':     ["Uplifting and spiritual — the choir is going to love this.", "Soul in every step.", "Music that moves more than your feet."],
    }

    opener = random.choice(mood_openers.get(mood_str, ["Alright, check this out", "Got you covered", "Here's what I cooked up"]))
    flavor = random.choice(genre_flavor.get(genre, ["Pattern is dialed in and ready."]))

    if action == 'mix':
        mix_pool = [
            f"Mixed and balanced your {genre_title} session — kick is punchy, stereo field is wide, everything sits right in the pocket.",
            f"Dialed in the levels for you. {genre_title} needs that specific balance and I got it right. Bass is tight, highs are crisp.",
            f"Your {genre_title} mix is sorted — volumes, panning, the whole thing. Should translate well on any speakers.",
            f"Mix done! Hi-hats panned for stereo width, kick sitting front and center. Professional sound, ready to bounce.",
        ]
        result['message'] = random.choice(mix_pool)

    elif action == 'variation':
        var_pool = [
            f"Flipped the pattern a bit — kept the core {genre_title} groove but added some unexpected hits and fills. Keeps it interesting.",
            f"Variation locked in. Same vibe, different texture. Those subtle changes make it sound less repetitive over 4 bars.",
            f"Switched things up without losing the {genre_title} feel. Ghost notes on the snare, some hi-hat movement, fresh energy.",
            f"Added some flavor to your pattern — a few fills here, some syncopation there. Should feel more alive now.",
        ]
        result['message'] = random.choice(var_pool)

    elif action == 'beat':
        beat_pool = [
            f"{opener} — {genre_title} at {bpm} BPM. {flavor}",
            f"Laid down a {genre_title} pattern at {bpm} BPM for you. {flavor}",
            f"Here's your {genre_title} beat — {bpm} BPM, proper {genre_title} DNA in every hit. {flavor}",
            f"{genre_title} pattern ready at {bpm} BPM. {opener.lower().rstrip('.')}. {flavor}",
        ]
        result['message'] = random.choice(beat_pool)

    else:  # full production
        full_pool = [
            f"{opener} — {genre_title} at {bpm} BPM, full production. {flavor} Mix is dialed in, levels are balanced, ready to record over.",
            f"Full {genre_title} production at {bpm} BPM. {flavor} Beat patterns, bass, lead, and mix settings all sorted.",
            f"Here's the full {genre_title} session — {bpm} BPM. {opener.lower().rstrip('.')}. {flavor} Everything from the drums to the mix is ready.",
            f"{genre_title} production locked at {bpm} BPM. {flavor} Full arrangement with professional mix — let's hear it.",
        ]
        result['message'] = random.choice(full_pool)

    # ── Producer Tips — specific, actionable, not generic ─────────────────────
    tips = list(genre_data.get('tips', []))
    random.shuffle(tips)

    scale_options = GENRE_SCALES.get(genre, ['minor', 'major'])
    suggested_scale = random.choice(scale_options)
    theory_tips = [
        f"Try a {suggested_scale} scale on the Piano Roll for your Lead melody — matches this {genre_title} feel perfectly",
        f"{suggested_scale.replace('_', ' ').title()} scale on the Bass will lock in with these drum hits",
        f"Open Piano Roll on the Lead channel and try {suggested_scale.replace('_', ' ')} — it's going to sound right at home",
    ]
    if mood_str in ('dark', 'aggressive', 'melancholic'):
        theory_tips.append(f"Phrygian or natural minor will really nail that {mood_str or 'dark'} feeling you're going for")
    elif mood_str in ('uplifting', 'happy', 'groovy'):
        theory_tips.append(f"Major pentatonic is going to keep this feeling bright and {mood_str} — try it on the Lead")

    tips.insert(random.randint(0, max(1, len(tips))), random.choice(theory_tips))

    result['suggestions'] = tips[:3]

    return result


def analyze_session_deep(state: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Deep Music Theory, Arrangement & Mixing Audit for BeYou Studio sessions.
    Evaluates:
      - Key & scale best-fit detection across all melodic MIDI notes
      - Low-end centering & kick/bass stereo hygiene
      - Frequency register overlap (bass vs keys vs lead octave separation)
      - Velocity dynamics variance (human feel vs robotic flat lines)
      - Stereo panning width
      - BPM & swing pocket fit
      - Song arrangement block coverage
    """
    if not state or not isinstance(state, dict):
        return {
            'score': 70,
            'detected_key': 'C',
            'detected_scale': 'minor',
            'summary': 'No live session state supplied. Open a pattern and re-run Audit for deep key, mix, and arrangement diagnostics.',
            'issues': [],
            'strengths': [],
            'suggestions': ['Load an Era Rack or create a pattern, then run Audit again.'],
        }

    channels = state.get('channels') or []
    bpm = float(state.get('bpm') or 140)
    swing = float(state.get('swing') or 0)
    playlist = state.get('playlist') or {}

    active_channels = [
        c for c in channels
        if any(c.get('steps') or []) or len(c.get('notes') or []) > 0
    ]
    issues: List[str] = []
    strengths: List[str] = []
    suggestions: List[str] = []
    score = 92

    if len(active_channels) < 3:
        issues.append(f'Sparse instrumentation: only {len(active_channels)} active channel(s)')
        suggestions.append('Add a harmonic bed (Keys/Strings/Organ) and rhythmic layer (Hat/Shaker/Conga).')
        score -= 18
    else:
        strengths.append(f'{len(active_channels)} active channels layered')

    # Best-fit key & scale inference across all melodic MIDI notes
    all_pcs: List[int] = []
    bass_midis: List[int] = []
    keys_midis: List[int] = []
    lead_midis: List[int] = []
    all_vels: List[float] = []

    for c in active_channels:
        nm = str(c.get('name') or '').lower()
        inst = str(c.get('instrument') or '').lower()
        notes = c.get('notes') or []
        for n in notes:
            m = n.get('midi')
            if isinstance(m, (int, float)):
                m_int = int(m)
                if c.get('type') != 'drum':
                    all_pcs.append(m_int % 12)
                if any(k in nm or k in inst for k in ('bass', '808', 'reese', 'acid', 'upright')):
                    bass_midis.append(m_int)
                elif any(k in nm or k in inst for k in ('key', 'piano', 'rhodes', 'pad', 'organ', 'strings', 'harpsichord', 'choir')):
                    keys_midis.append(m_int)
                elif any(k in nm or k in inst for k in ('lead', 'pluck', 'sitar', 'flute', 'brass', 'marimba', 'guitar', 'retro', 'supersaw')):
                    lead_midis.append(m_int)
            v = n.get('velocity')
            if isinstance(v, (int, float)):
                all_vels.append(float(v))
        for st_active, vel in zip(c.get('steps') or [], c.get('velocity') or []):
            if st_active and isinstance(vel, (int, float)):
                all_vels.append(float(vel))

    detected_key, detected_scale, best_fit = 'C', 'minor', 1.0
    if all_pcs:
        best_score = -1.0
        candidate_scales = ('minor', 'major', 'dorian', 'harmonic_minor', 'phrygian', 'phrygian_dominant', 'lydian', 'mixolydian', 'blues', 'yaman', 'bhairav')
        for root_idx, note_name in enumerate(NOTES):
            for sc_name in candidate_scales:
                sc_set = {(root_idx + iv) % 12 for iv in SCALES[sc_name]}
                in_key = sum(1 for pc in all_pcs if pc in sc_set)
                ratio = in_key / len(all_pcs)
                # Prefer simpler diatonic modes slightly on ties
                tie_bonus = 0.01 if sc_name in ('minor', 'major', 'dorian') else 0.0
                if ratio + tie_bonus > best_score:
                    best_score = ratio + tie_bonus
                    best_fit = ratio
                    detected_key = note_name
                    detected_scale = sc_name
        if best_fit >= 0.90:
            strengths.append(f'Tight harmonic fit in {detected_key} {detected_scale.replace("_", " ")} ({int(best_fit * 100)}%)')
        else:
            issues.append(f'Out-of-key notes detected vs {detected_key} {detected_scale.replace("_", " ")} ({int(best_fit * 100)}% fit)')
            suggestions.append(f'Enable Piano Roll Scale Fold in {detected_key} {detected_scale.replace("_", " ")} to lock stray tones.')
            score -= 10
    else:
        issues.append('No pitched MIDI notes found (drums only)')
        suggestions.append('Use AI Melody -> Harmonize Chords or Write Melody to build harmonic foundation.')
        score -= 12

    # Low-end stereo hygiene
    for c in active_channels:
        nm = str(c.get('name') or '').lower()
        inst = str(c.get('instrument') or '').lower()
        pan = abs(float(c.get('pan') or 0))
        if any(k in nm or k in inst for k in ('kick', '808', 'sub', 'reese', 'acid', 'upright')) and pan > 0.06:
            issues.append(f'{c.get("name")} is panned off-center ({c.get("pan")}) — weakens mono sub punch')
            suggestions.append('Keep Kick and sub Bass dead-center (pan 0.0) for tight club/phone translation.')
            score -= 8

    # Register separation check (prevent muddy bass/keys/lead overlap)
    if bass_midis and keys_midis:
        bass_avg = sum(bass_midis) / len(bass_midis)
        keys_avg = sum(keys_midis) / len(keys_midis)
        if keys_avg - bass_avg < 12:
            issues.append('Bass and Keys/Chords registers sit less than 1 octave apart (low-mid mud risk)')
            suggestions.append('High-pass Keys around 120-180 Hz or voice chords 1 octave higher.')
            score -= 8
        else:
            strengths.append('Healthy octave separation between Bass and Keys')

    if keys_midis and lead_midis:
        keys_avg = sum(keys_midis) / len(keys_midis)
        lead_avg = sum(lead_midis) / len(lead_midis)
        if lead_avg < keys_avg:
            issues.append('Lead melody sits below Keys/Chords average pitch (masking risk)')
            suggestions.append('Raise Lead +12 semitones or thin Keys upper extensions so the hook cuts through.')
            score -= 6

    # Velocity humanization variance check
    if len(all_vels) >= 8:
        mean_v = sum(all_vels) / len(all_vels)
        var_v = sum((v - mean_v) ** 2 for v in all_vels) / len(all_vels)
        std_v = math.sqrt(var_v)
        if std_v < 0.035:
            issues.append('Flat velocity dynamics (sounds quantized/robotic)')
            suggestions.append('Click Humanize in AI Melody or drag Piano Roll VEL bars for metric accents.')
            score -= 7
        else:
            strengths.append(f'Expressive velocity range (std {std_v:.2f})')

    # Stereo width check
    pans = [float(c.get('pan') or 0) for c in active_channels]
    pan_spread = (max(pans) - min(pans)) if pans else 0.0
    if len(active_channels) >= 4 and pan_spread < 0.12:
        issues.append('Narrow stereo field — almost all instruments are near center')
        suggestions.append('Spread hats/shakers (+0.18/-0.18), Keys (-0.14), and Lead/Flute/Sitar (+0.16).')
        score -= 6
    elif pan_spread >= 0.25:
        strengths.append('Wide stereo separation')

    # Groove pocket / swing check
    if 74 <= bpm <= 112 and swing < 0.03:
        issues.append(f'Straight grid at {int(bpm)} BPM (vintage/lo-fi/funk pockets breathe with swing)')
        suggestions.append('Try 10-16% Swing in the top transport bar for a looser, head-nodding groove.')
        score -= 5

    # Playlist arrangement check
    blocks = sum(len(t.get('blocks') or []) for t in (playlist.get('tracks') or []))
    if blocks == 0:
        suggestions.append('No Song Playlist blocks yet — click Auto-Arrange in Playlist to build a 48-bar song.')
    else:
        strengths.append(f'{blocks} arrangement block(s) in Song Playlist')

    score = max(25, min(100, score))
    key_label = f'{detected_key} {detected_scale.replace("_", " ").title()}'
    summary_parts = [f'Score {score}/100 | Key: {key_label} ({int(best_fit * 100)}% fit) | {int(bpm)} BPM']
    if issues:
        summary_parts.append('Issues: ' + '; '.join(issues[:4]))
    else:
        summary_parts.append('Zero major theory/mix conflicts detected.')
    if suggestions:
        summary_parts.append('Next: ' + suggestions[0])

    return {
        'score': score,
        'detected_key': detected_key,
        'detected_scale': detected_scale,
        'key_fit': round(best_fit, 2),
        'summary': ' | '.join(summary_parts),
        'issues': issues,
        'strengths': strengths,
        'suggestions': suggestions,
    }

"""Adapter: presents a clip read by the local reference pool to xklip.Aktarici (which expects Biped names).

Only generic mapping lives here; the reader, the clip data and renders made from it stay out of the repository.
Pool tool folder: env SEFER_RDR_ARACLAR, default D:/Ortak/rea/rdr2/araclar.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.environ.get("SEFER_RDR_ARACLAR", "D:/Ortak/rea/rdr2/araclar"))
from rdr_poz import RdrKlip  # noqa: E402

ADLAR = {"Bip01_Pelvis": "SKEL_Pelvis", "Bip01_Spine": "SKEL_Spine0", "Bip01_Spine1": "SKEL_Spine3",
         "Bip01_Neck": "SKEL_Neck0", "Bip01_Head": "SKEL_Head"}
for _s in "LR":
    ADLAR.update({f"Bip01_{_s}_{b}": f"SKEL_{_s}_{r}" for b, r in (
        ("Clavicle", "Clavicle"), ("UpperArm", "UpperArm"), ("Forearm", "Forearm"), ("Hand", "Hand"),
        ("Thigh", "Thigh"), ("Calf", "Calf"), ("Foot", "Foot"), ("Toe0", "Toe0"),
        ("Finger0", "Finger00"), ("Finger0Nub", "Finger01"), ("Finger1", "Finger20"), ("Finger1Nub", "Finger21"))})


class Klip:
    """Same surface as xklip.Klip; ticks are seconds."""

    def __init__(self, sozluk, klip=None):
        self.k = RdrKlip(sozluk, klip)
        self.t0, self.t1 = 0.0, self.k.sure
        self.sira = list(ADLAR) + ["Bip01_HeadNub"]
        self.ebeveyn = dict.fromkeys(self.sira)
        self.bind = self._cevir(self.k.dunya(None))

    @staticmethod
    def _cevir(w):
        d = {ad: w[r] for ad, r in ADLAR.items()}
        bas, boyun = w["SKEL_Head"], w["SKEL_Neck0"]
        uc = bas.copy()                                    # a point just above the head, for rest alignment
        yon = bas[:3, 3] - boyun[:3, 3]
        uc[:3, 3] = bas[:3, 3] + yon / np.linalg.norm(yon) * 0.15
        d["Bip01_HeadNub"] = uc
        return d

    def dunya(self, t=None):
        return self._cevir(self.k.dunya(t))

package org.receipts.collector;

import static org.junit.Assert.*;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticRemittanceEligibilityTest {
    @Test public void nativeEligibilityFailsClosedOnMissingAndDiscrepantData() throws Exception {
        JSONObject original = new JSONObject("{\"expected\":\"500\"}");
        JSONObject draft = new JSONObject("{\"status\":\"COLLECTED\",\"date\":\"2026-12-24\",\"amount\":\"500.00\",\"commission\":\"30\"}");
        assertTrue(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
        assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, false, false, false));
        assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, true, false));
        assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, false, true));
        draft.put("amount", "499"); assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
        draft.put("amount", "501"); assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
        draft.put("amount", "500"); draft.put("commission", ""); assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
        draft.put("commission", "0"); assertTrue(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
        assertFalse(SyntheticRemittanceEligibility.eligible(new JSONObject(), draft, true, false, false));
        draft.put("status", "RETURNED"); draft.put("amount", ""); draft.put("commission", ""); draft.put("reason", "test");
        assertTrue(SyntheticRemittanceEligibility.eligible(original, draft, false, false, false));
        draft.put("reason", " "); assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, false, false, false));
        draft.put("status", "DEFERRED"); assertFalse(SyntheticRemittanceEligibility.eligible(original, draft, true, false, false));
    }
}

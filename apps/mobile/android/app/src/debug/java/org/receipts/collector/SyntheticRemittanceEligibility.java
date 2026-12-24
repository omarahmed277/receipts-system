package org.receipts.collector;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import org.json.JSONObject;

/** Fail-closed synthetic validation. Call only on native-owned records and policy. */
final class SyntheticRemittanceEligibility {
    static boolean eligible(JSONObject original, JSONObject draft, boolean approvedManualReporting,
                            boolean claimed, boolean staged) {
        if (original == null || draft == null || claimed || staged) return false;
        String status = draft.optString("status", "");
        String date = draft.optString("date", "");
        try {
            if (!date.matches("\\d{4}-\\d{2}-\\d{2}") || !LocalDate.parse(date).toString().equals(date)) return false;
        } catch (DateTimeParseException invalid) { return false; }
        String amount = draft.optString("amount", ""), commission = draft.optString("commission", "");
        if (status.equals("CANCELLED") || status.equals("RETURNED")) {
            return !draft.optString("reason", "").trim().isEmpty() && amount.isEmpty() && commission.isEmpty();
        }
        if (!status.equals("COLLECTED") || !approvedManualReporting) return false;
        String expected = original.optString("expected", "");
        if (!decimal(expected) || !decimal(amount) || !decimal(commission)) return false;
        BigDecimal gross = new BigDecimal(amount), reported = new BigDecimal(commission), official = new BigDecimal(expected);
        return gross.signum() > 0 && reported.signum() >= 0 && reported.compareTo(gross) <= 0 && gross.compareTo(official) == 0;
    }

    private static boolean decimal(String value) { return value.matches("[0-9]{1,30}(\\.[0-9]{1,20})?"); }
}

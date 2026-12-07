"use client";

import { useState } from "react";
import { setCaptainsFrozen } from "@/lib/vo/actions/setup";
import { useLive } from "@/lib/vo/live";
import { SETTINGS } from "@/lib/vo/queries";
import { useAction } from "@/lib/vo/use-action";
import { FieldLabel, LoadingBlock, Notice, Panel, PixelButton, PixelInput } from "@/components/v2/ui";

/**
 * The panic switch: while it's on, every captain action is refused on the
 * server and every captain's screen says so. Admins keep working, which is the
 * point: freeze, fix, unfreeze.
 */
export function PanicSwitch() {
  const { data: settings, isLoading } = useLive(SETTINGS.key, SETTINGS.tables, SETTINGS.fetch);
  const action = useAction();
  const [reason, setReason] = useState("");
  const frozen = !!settings?.captains_frozen;

  const toggle = () =>
    action.run(() => setCaptainsFrozen(!frozen, frozen ? null : reason)).then((r) => {
      if (r.ok) setReason("");
    });

  return (
    <Panel title="PANIC SWITCH" edge={frozen ? "#E4572E" : undefined}>
      {isLoading ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-4">
          <p className="font-pixel text-[9px] leading-[1.6]">
            {frozen ? (
              <span className="pixel-blink text-[#F07050]">CAPTAINS FROZEN</span>
            ) : (
              <span className="text-signal">CAPTAINS CAN ACT</span>
            )}
          </p>
          {frozen && settings?.freeze_reason && (
            <p className="text-sm text-dust">Reason shown to captains: {settings.freeze_reason}</p>
          )}
          {!frozen && (
            <div>
              <FieldLabel htmlFor="freeze-reason">REASON (OPTIONAL, SHOWN TO CAPTAINS)</FieldLabel>
              <PixelInput
                id="freeze-reason"
                value={reason}
                maxLength={120}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Fixing a mis-click in the duel draft"
              />
            </div>
          )}
          <PixelButton
            variant={frozen ? "primary" : "danger"}
            onClick={toggle}
            loading={action.pending}
          >
            {frozen ? "UNFREEZE CAPTAINS" : "FREEZE ALL CAPTAINS"}
          </PixelButton>
          {action.error && <Notice onDismiss={action.clearError}>{action.error}</Notice>}
        </div>
      )}
    </Panel>
  );
}

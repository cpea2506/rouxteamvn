import { defineParams } from "@sveltejs/kit/params";

export const params = defineParams({
    /** An address without the slash at its end, which Kit leaves in a parameter of several parts. */
    address: (address) => address.replace(/\/$/, ""),
});

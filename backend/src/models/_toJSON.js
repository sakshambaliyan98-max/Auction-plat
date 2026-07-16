// ============================================================================
// SHARED toJSON TRANSFORM
// ============================================================================
// Every model gets this applied so the API response shape matches what the
// frontend already expects from the old SQL version: an `id` string field
// instead of Mongo's `_id`, and no internal `__v` version key leaking out.
// (ObjectId ref fields like bidder_id/created_by are turned into plain hex
// strings automatically by Mongoose/BSON's own toJSON -- no extra work needed.)
// ============================================================================

function applyToJSON(schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      return ret;
    },
  });
}

module.exports = applyToJSON;

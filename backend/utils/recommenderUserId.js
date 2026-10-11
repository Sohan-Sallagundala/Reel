function recommenderUserId(mongoId) {
  const str = String(mongoId);
  let hash = 0;
  for (let i = 0; i < str.length; i++)
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return 1000000 + (hash % 900000000);
}
module.exports = { recommenderUserId };

//useful to convert a MongoDB user ID to a numeric ID for the recommender service.

import {protectedRoute,requireAuthenticatedUser,json,userRequests,settings,getUserAccessStatus} from "../../../../lib/access";
export const GET=protectedRoute(requireAuthenticatedUser,async(req,user)=>{
 const [state,config,requests]=await Promise.all([getUserAccessStatus(user.id),settings(),userRequests(user.id)]);
 return json({success:true,user,...state,settings:config,request:requests[0]||null,decision:requests.find(x=>["APPROVED","REJECTED"].includes(x.status))||null})
})

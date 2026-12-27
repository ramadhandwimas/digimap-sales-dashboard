export type StaffLobTotal={qty:number;amount:number};
export type WeeklyStaffRow={name:string;previous:StaffLobTotal;current:StaffLobTotal;lobs:{label:string;previous:StaffLobTotal;current:StaffLobTotal}[]};
const zero=()=>({qty:0,amount:0});
type Person={name:string;weeks:[Map<string,StaffLobTotal>,Map<string,StaffLobTotal>]};

export function createWeeklyStaffPerformance(){
 const people=new Map<string,Person>();
 return {
  add(id:string,name:string,side:0|1,lob:string,qty:number,amount:number){
   const key=id.toUpperCase();
   let person=people.get(key);
   if(!person){person={name:"",weeks:[new Map(),new Map()]};people.set(key,person)}
   if(name&&(side===1||!person.name))person.name=name;
   const total=person.weeks[side].get(lob)??zero();
   total.qty+=qty;total.amount+=amount;
   person.weeks[side].set(lob,total);
  },
  rows():WeeklyStaffRow[]{
   return [...people.values()].map(({name,weeks:[a,b]})=>{
    const lobs=[...new Set([...a.keys(),...b.keys()])].map(label=>({label,previous:a.get(label)??zero(),current:b.get(label)??zero()}))
     .sort((x,y)=>(x.current.amount-x.previous.amount)-(y.current.amount-y.previous.amount)||x.label.localeCompare(y.label,"id"));
    const sum=(key:"previous"|"current")=>lobs.reduce((t,lob)=>({qty:t.qty+lob[key].qty,amount:t.amount+lob[key].amount}),zero());
    return{name:name||"Nama tidak tercatat",previous:sum("previous"),current:sum("current"),lobs};
   }).sort((x,y)=>(x.current.amount-x.previous.amount)-(y.current.amount-y.previous.amount)||x.name.localeCompare(y.name,"id"));
  }
 };
}

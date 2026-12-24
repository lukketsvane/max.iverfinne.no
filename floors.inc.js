// The first floor at or below a point: a ledge, or the soil under it. What falls, drips or throws a shadow asks here.
function floorUnder(x,y){var soil=bodyFloorY(x,y),ledge=window.MaxStageLayout.landing(stageLayout(),x,y,x,soil);return ledge?ledge.y:soil;}
// Light, middle and dark of what each garden's floors are made of, read from its own pictures.
var GROUND_INK=[
  ['#616850','#4c3d33','#303735'],['#91896a','#5c5c53','#37251f'],['#dcf1f6','#87b6df','#3f5e88'],['#7b8d81','#575d61','#43433f'],
  ['#aba161','#575d4d','#323436'],['#9ea389','#6e7669','#39474c'],['#c9bd4c','#887c31','#61551b'],['#9a8d44','#705235','#4b2d20'],
  ['#7d7f58','#61472f','#3a2a1f'],['#7b8018','#4d4e25','#302e1e'],['#d4e1e7','#a4b6c4','#697c91'],['#937c3a','#594a21','#362a18'],
  ['#bab67d','#686351','#43413b'],['#eef6fb','#b7cad8','#6f8597'],['#cfca6b','#99973d','#585929'],['#81936a','#637455','#293d32'],
  ['#e2dbd3','#ac9480','#674d3b'],['#b18f3f','#62512a','#3e3724'],['#898d4f','#3e4847','#262b2f'],['#abb7a7','#83918b','#47545a']];
function groundInk(){return GROUND_INK[(worldLevel()-1)%GROUND_INK.length];}
